import { getApiRoot, parseJson, resolveUploadUrl } from "@/lib/api";

export { resolveUploadUrl };
import { authedFetch } from "@/lib/auth";
import { formatWallClock } from "@/lib/utils";
import type { CreatedByUser } from "@/lib/createdBy";
import type { AssessmentType } from "./assessmentTaxonomy";

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  pages: number;
}

export interface AcademyClass {
  _id: string;
  sessionId?: string | { _id: string; name?: string; status?: string };
  className: string;
  totalSubjects: number;
  status: "active" | "inactive";
  createdAt?: string;
  createdBy?: CreatedByUser | string;
}

export interface AcademySubject {
  _id: string;
  subjectName: string;
  subjectCode: string;
  classId: string;
  status: "active" | "inactive";
  /** required = core; choice = elective sharing choiceGroupName with siblings */
  enrollmentType?: "required" | "choice";
  choiceGroupName?: string;
  pickCount?: number;
  /** Share of student tuition for this subject’s teacher pool (e.g. 10, 15, 20). */
  tuitionSharePercent?: number;
  /** Active students enrolled in this subject (selectedSubjects / full-package). */
  enrolledStudents?: number;
  createdBy?: CreatedByUser | string;
}

/** Virtual group derived from subjects that share choiceGroupName (not a DB collection). */
export interface AcademySubjectChoiceGroup {
  _id: string;
  classId?: string;
  groupName: string;
  subjectIds: AcademySubject[] | string[];
  pickCount: number;
  status?: "active" | "inactive";
}

export interface EnrollmentSubjectLayout {
  hasChoiceGroups: boolean;
  coreSubjects: AcademySubject[];
  choiceGroups: {
    _id: string;
    groupName: string;
    pickCount: number;
    subjects: AcademySubject[];
  }[];
  disciplineId?: string | null;
  sharedSubjects?: AcademySubject[];
  streamSubjects?: AcademySubject[];
}

export interface AcademyDiscipline {
  _id: string;
  name: string;
  code: string;
  classId: string | { _id: string; className?: string };
  subjectIds: AcademySubject[] | string[];
  status: "active" | "inactive";
  createdAt?: string;
  createdBy?: CreatedByUser | string;
}

export interface AcademyDisciplinesListMeta {
  requiresDiscipline: boolean;
  suggestsDisciplines: boolean;
}

export interface AcademySection {
  _id: string;
  sectionName: string;
  classId: string | AcademyClass;
  useClassSubjects: boolean;
  subjectIds: AcademySubject[] | string[];
  status: "active" | "inactive";
  createdBy?: CreatedByUser | string;
}

export interface AcademyFeeStructure {
  _id: string;
  classId: string | AcademyClass;
  perSubjectFee: number;
  fullPackageFee: number;
  admissionFee: number;
  status: string;
  effectiveDate?: string;
  createdBy?: CreatedByUser | string;
}

export interface AcademicRecord {
  institutionName?: string;
  className?: string;
  totalMarks?: number;
  obtainedMarks?: number;
  percentage?: number;
  year?: string;
}

export type AcademyStudentStatus = "pending_fee" | "active" | "inactive" | "suspended";

export interface AcademyStudentProvisionalBody {
  studentName: string;
  fatherName: string;
  phone: string;
  dateOfBirth: string;
  gender: string;
  classId: string;
  description?: string;
}

export interface AcademyStudentRegisterBody {
  studentName: string;
  fatherName: string;
  dateOfBirth: string;
  nationality?: string;
  guardianName?: string;
  guardianRelation?: string;
  fatherGuardianCnic?: string;
  guardianOccupation?: string;
  guardianWorkAddress?: string;
  guardianEmail?: string;
  parentPassword?: string;
  studentEmail?: string;
  postalAddress?: string;
  contactPhoneRes?: string;
  phone?: string;
  mobileNo?: string;
  permanentAddress?: string;
  currentSchoolCollege?: string;
  academicHistory?: AcademicRecord[];
  gender: string;
  classId: string;
  sectionId: string;
  disciplineId?: string;
  selectedSubjects: string[];
  isFullPackage: boolean;
  discountAmount?: number;
  monthlyFeeDiscount?: number;
  admissionFeeDiscount?: number;
  defaultChargeIds?: string[];
}

export interface AcademyStudentActivateBody extends AcademyStudentRegisterBody {
  parentPassword?: string;
  studentPassword?: string;
  paymentMethod?: "cash" | "bank_transfer" | "online" | "other";
  receiptNumber?: string;
  paymentDate?: string;
}

export type AcademyStudentDirectRegisterBody = AcademyStudentActivateBody & {
  studentName: string;
  fatherName: string;
  dateOfBirth: string;
  classId: string;
  sectionId: string;
};

export interface AcademyStudentActivateResult {
  student: AcademyStudent;
  credentials: {
    studentId: string;
    rollNumber: string;
    parentEmail: string;
    parentPassword: string;
    /** @deprecated student portal removed */
    studentEmail?: string;
    studentPassword?: string;
  };
}

export interface AcademyStudent {
  _id: string;
  studentId?: string;
  registrationNumber?: string;
  rollNumber?: string;
  studentName: string;
  photoImage?: string;
  fatherName: string;
  dateOfBirth?: string;
  nationality?: string;
  guardianName?: string;
  guardianRelation?: string;
  fatherGuardianCnic?: string;
  guardianOccupation?: string;
  guardianWorkAddress?: string;
  guardianEmail?: string;
  studentEmail?: string;
  postalAddress?: string;
  contactPhoneRes?: string;
  phone?: string;
  intakeNotes?: string;
  permanentAddress?: string;
  currentSchoolCollege?: string;
  academicHistory?: AcademicRecord[];
  gender?: "male" | "female" | "other";
  address?: string;
  classId: string | AcademyClass;
  sectionId?: string | AcademySection;
  disciplineId?: string | AcademyDiscipline | null;
  selectedSubjects: AcademySubject[] | string[];
  isFullPackage: boolean;
  monthlyFee: number;
  admissionFee: number;
  monthlyFeeDiscount?: number;
  admissionFeeDiscount?: number;
  discountAmount?: number;
  /** Concession category key the discounts came from (Academic Setup). */
  concessionCategory?: string;
  concessionPercent?: number;
  /** Active tuition relief — only one at a time. */
  feeReliefType?: "" | "concession" | "exemption";
  exemptionRemarks?: string;
  defaultChargeIds?: string[];
  /** Staff have chosen this student's charges; until then pay windows tick all by default. */
  chargesChosen?: boolean;
  totalFee: number;
  status: AcademyStudentStatus;
  createdAt?: string;
  activatedAt?: string;
  createdBy?: CreatedByUser | string;
}

export interface FeePreview {
  monthlyFee: number;
  admissionFee: number;
  subtotal?: number;
  monthlyFeeDiscount?: number;
  admissionFeeDiscount?: number;
  discountAmount?: number;
  totalFee: number;
  perSubjectFee?: number;
  fullPackageFee?: number;
}

export interface AcademyFeeRecord {
  _id: string;
  studentId: AcademyStudent | string;
  month: number;
  year: number;
  amount: number;
  feeType: "admission" | "monthly" | "stationery";
  status: "pending" | "paid" | "overdue" | "waived";
  dueDate?: string;
  receiptNumber?: string;
  paidAt?: string;
  paymentMethod?: string;
  paymentSlip?: string;
  paymentSlipNumber?: string;
  notes?: string;
  /** Voucher amount before a collection-time adjustment (amount is the final payable). */
  originalAmount?: number;
  /** Set when staff waived this month by hand. */
  waiver?: {
    reason?: string;
    by?: { _id: string; name?: string; email?: string } | string;
    at?: string;
  };
  /** Money received so far; below `amount` while being paid in installments. */
  paidAmount?: number;
  /** Every payment (installment) received against this voucher. */
  payments?: {
    amount: number;
    paidAt?: string;
    paymentMethod?: string;
    paymentSlipNumber?: string;
    receiptNumber?: string;
    notes?: string;
  }[];
  adjustment?: {
    kind: FeeAdjustmentKind;
    /** Signed change: negative reduced the fee, positive added to it. */
    amount: number;
    reason?: string;
    by?: string;
    at?: string;
  };
  components?: {
    name: string;
    amount: number;
    kind?: "tuition" | "admission" | "charge";
    chargeId?: string;
    /** Taken out of the agreed fee (internal split), not added on top. */
    included?: boolean;
  }[];
  /** Collected before its billing month started. */
  paidInAdvance?: boolean;
  /** Unpaid monthly vouchers for this student, across every month. */
  unpaidMonthCount?: number;
  unpaidFrom?: string;
  unpaidTo?: string;
  /** Latest fee this student paid before this voucher's month. */
  previousPaid?: { period: string; amount: number; paidAt?: string };
  /** Fees paid before / after this voucher's month. */
  previousPaidCount?: number;
  laterPaidCount?: number;
}

export interface AcademyTimetableSlot {
  _id: string;
  classId: string;
  subjectId: AcademySubject | string;
  dayOfWeek: number;
  dayName?: string;
  startTime: string;
  endTime: string;
  room?: string;
}

export interface AcademyAttendanceRecord {
  _id: string;
  studentId: string;
  date: string;
  /** School day (YYYY-MM-DD) computed by the server in the academy timezone, when provided. */
  ymd?: string;
  status: "present" | "absent" | "late" | "leave";
  source?: "manual" | "ai" | "auto";
  checkIn?: string;
  checkOut?: string;
  confidence?: number;
  subjectId?: AcademySubject | string;
  notes?: string;
  markedBy?: string | { _id?: string; name?: string } | null;
  /** Set after admin Confirm & Notify for absent parent alerts. */
  parentNotifiedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface AcademyAssessmentRecord {
  _id: string;
  studentId: string;
  classTestId?:
  | string
  | {
    _id: string;
    title?: string;
    seriesLabel?: string;
    occurrenceIndex?: number;
    createdBy?: CreatedByUser | string;
    teacherId?: CreatedByUser | string;
  };
  subjectId?: AcademySubject | string;
  title: string;
  assessmentType: string;
  examDate: string;
  totalMarks: number;
  obtainedMarks: number;
  isAbsent?: boolean;
  remarks?: string;
  testPaperImage?: string;
  createdBy?: CreatedByUser | string;
  recordedBy?: CreatedByUser | string;
}

export interface AcademyStudentRecord {
  student: AcademyStudent;
  enrollment: {
    isFullPackage: boolean;
    subjectCount: number;
    classSubjectsTotal: number;
    subjects: AcademySubject[];
  };
  timetable: AcademyTimetableSlot[];
  attendance: {
    summary: {
      present: number;
      absent: number;
      late: number;
      leave: number;
      total: number;
      attendanceRate: number | null;
    };
    records: AcademyAttendanceRecord[];
  };
  fees: {
    summary: {
      recordsCount: number;
      totalPaid: number;
      totalPending: number;
      byStatus: Record<string, number>;
    };
    /** Active tuition relief (absent for teachers). */
    relief?: FeeReliefInfo;
    records: AcademyFeeRecord[];
  };
  assessments: {
    summary: {
      count: number;
      averagePercentage: number | null;
      highestPercentage: number | null;
      lowestPercentage: number | null;
    };
    records: AcademyAssessmentRecord[];
  };
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await authedFetch(`/student-management${path}`, init);
  const body = await parseJson<{ success?: boolean; data?: T; message?: string; pagination?: Pagination }>(res);
  if (!res.ok) throw new Error(body.message || `Request failed (${res.status})`);
  return body.data as T;
}

// Classes
export const fetchAcademyClasses = (params?: { search?: string; status?: string; sessionId?: string }) => {
  const q = new URLSearchParams();
  if (params?.search) q.set("search", params.search);
  if (params?.status) q.set("status", params.status);
  if (params?.sessionId) q.set("sessionId", params.sessionId);
  const qs = q.toString();
  return api<AcademyClass[]>(`/classes${qs ? `?${qs}` : ""}`);
};

export const createAcademyClass = (body: {
  sessionId: string;
  className: string;
  totalSubjects?: number;
  status?: string;
}) =>
  api<AcademyClass>("/classes", { method: "POST", body: JSON.stringify(body) });

export const updateAcademyClass = (id: string, body: Partial<AcademyClass>) =>
  api<AcademyClass>(`/classes/${id}`, { method: "PATCH", body: JSON.stringify(body) });

export const deleteAcademyClass = (id: string) =>
  api<{ deleted: boolean }>(`/classes/${id}`, { method: "DELETE" });

export interface AcademyClassRecordStudent {
  _id: string;
  studentId: string;
  studentName: string;
  fatherName?: string;
  status: string;
  isFullPackage?: boolean;
  gender?: string;
  phone?: string;
}

export interface AcademyClassRecord {
  class: AcademyClass & { createdAt?: string; createdBy?: { name?: string; email?: string } };
  subjects: AcademySubject[];
  feeStructure: AcademyFeeStructure | null;
  feeStructureHistory: AcademyFeeStructure[];
  students: AcademyClassRecordStudent[];
  classTests: AcademyClassTest[];
  timetable: (AcademyTimetableSlot & { dayName?: string })[];
  stats: {
    subjectCount: number;
    studentCount: number;
    activeStudentCount: number;
    classTestCount: number;
    feeRecordsCount: number;
    totalFeesPaid: number;
    totalFeesPending: number;
  };
}

export const getAcademyClassRecord = (classId: string) =>
  api<AcademyClassRecord>(`/classes/${classId}/record`);

// Subjects
export const fetchSubjectsByClass = (
  classId: string,
  params?: { status?: string; sectionId?: string; disciplineId?: string },
) => {
  const qp = new URLSearchParams();
  if (params?.status) qp.set("status", params.status);
  if (params?.sectionId) qp.set("sectionId", params.sectionId);
  if (params?.disciplineId) qp.set("disciplineId", params.disciplineId);
  const q = qp.toString();
  return api<AcademySubject[]>(`/classes/${classId}/subjects${q ? `?${q}` : ""}`);
};

export const fetchEnrollmentSubjects = (
  classId: string,
  sectionId?: string,
  disciplineId?: string,
) => {
  const qp = new URLSearchParams();
  if (sectionId) qp.set("sectionId", sectionId);
  if (disciplineId) qp.set("disciplineId", disciplineId);
  const q = qp.toString();
  return api<EnrollmentSubjectLayout>(`/classes/${classId}/enrollment-subjects${q ? `?${q}` : ""}`);
};

/** Streams across a session, or one class when classId is set. */
export async function fetchAcademyDisciplines(params?: {
  sessionId?: string;
  classId?: string;
  status?: string;
}): Promise<{ data: AcademyDiscipline[]; meta: AcademyDisciplinesListMeta | null }> {
  const qp = new URLSearchParams();
  if (params?.sessionId) qp.set("sessionId", params.sessionId);
  if (params?.classId) qp.set("classId", params.classId);
  if (params?.status) qp.set("status", params.status);
  const q = qp.toString();
  const res = await authedFetch(`/student-management/disciplines${q ? `?${q}` : ""}`);
  const json = await parseJson<{
    success: boolean;
    data: AcademyDiscipline[];
    meta?: AcademyDisciplinesListMeta | null;
    message?: string;
  }>(res);
  if (!res.ok) throw new Error(json.message || `Request failed (${res.status})`);
  return { data: json.data || [], meta: json.meta ?? null };
}

/** Streams for a class (Medical / Engineering / ICS). Empty for 9th/10th until configured. */
export const fetchDisciplinesByClass = (classId: string, params?: { status?: string }) => {
  const q = params?.status ? `?status=${params.status}` : "";
  return api<AcademyDiscipline[]>(`/classes/${classId}/disciplines${q}`);
};

/** Full response with requiresDiscipline / suggestsDisciplines meta. */
export async function fetchDisciplinesByClassWithMeta(
  classId: string,
  params?: { status?: string },
): Promise<{ data: AcademyDiscipline[]; meta: AcademyDisciplinesListMeta }> {
  const q = params?.status ? `?status=${params.status}` : "";
  const res = await authedFetch(`/student-management/classes/${classId}/disciplines${q}`);
  const json = await parseJson<{
    success: boolean;
    data: AcademyDiscipline[];
    meta?: AcademyDisciplinesListMeta;
    message?: string;
  }>(res);
  if (!res.ok) throw new Error(json.message || `Request failed (${res.status})`);
  return {
    data: json.data || [],
    meta: json.meta || { requiresDiscipline: false, suggestsDisciplines: false },
  };
}

export const createAcademyDiscipline = (body: {
  name: string;
  code?: string;
  classId: string;
  subjectIds?: string[];
  status?: "active" | "inactive";
}) => api<AcademyDiscipline>("/disciplines", { method: "POST", body: JSON.stringify(body) });

export const createStandardDisciplines = (classId: string) =>
  api<{
    created: number;
    skipped: number;
    linked?: { code: string; count: number }[];
    suggestsDisciplines: boolean;
    disciplines: AcademyDiscipline[];
  }>(`/classes/${classId}/disciplines/defaults`, { method: "POST" });

export const updateAcademyDiscipline = (
  id: string,
  body: Partial<Pick<AcademyDiscipline, "name" | "code" | "status">> & { subjectIds?: string[] },
) => api<AcademyDiscipline>(`/disciplines/${id}`, { method: "PATCH", body: JSON.stringify(body) });

export const deleteAcademyDiscipline = (id: string) =>
  api<{ deleted: boolean }>(`/disciplines/${id}`, { method: "DELETE" });

/** Derived choice groups from subjects (same choiceGroupName within a class). */
export const fetchSubjectChoiceGroups = (classId: string) =>
  api<AcademySubjectChoiceGroup[]>(`/classes/${classId}/choice-groups`);

/** Create several choice subjects at once under one group name. */
export const createBulkChoiceSubjects = (
  classId: string,
  body: {
    groupName: string;
    subjects: { subjectName: string; subjectCode: string }[];
    pickCount?: number;
  },
) =>
  api<{ groupName: string; pickCount: number; subjects: AcademySubject[] }>(
    `/classes/${classId}/subjects/bulk-choice`,
    {
      method: "POST",
      body: JSON.stringify(body),
    },
  );

export const fetchSectionsByClass = (classId: string, params?: { status?: string }) => {
  const q = params?.status ? `?status=${params.status}` : "";
  return api<AcademySection[]>(`/classes/${classId}/sections${q}`);
};

export interface AcademySectionWithClass extends AcademySection {
  className?: string | null;
  sessionName?: string | null;
  sessionId?: string | { _id: string; name?: string } | null;
}

export const fetchAcademySectionsBySession = (
  sessionId?: string,
  params?: { status?: string }
) => {
  const q = new URLSearchParams();
  if (sessionId) q.set("sessionId", sessionId);
  if (params?.status) q.set("status", params.status);
  const qs = q.toString();
  return api<AcademySectionWithClass[]>(`/sections${qs ? `?${qs}` : ""}`);
};

export const createAcademySection = (body: {
  sectionName: string;
  classId: string;
  useClassSubjects?: boolean;
  subjectIds?: string[];
  status?: string;
}) => api<AcademySection>("/sections", { method: "POST", body: JSON.stringify(body) });

export const updateAcademySection = (id: string, body: Partial<AcademySection> & { subjectIds?: string[] }) =>
  api<AcademySection>(`/sections/${id}`, { method: "PATCH", body: JSON.stringify(body) });

export const deleteAcademySection = (id: string) =>
  api<{ deleted: boolean }>(`/sections/${id}`, { method: "DELETE" });

export const createAcademySubject = (body: {
  subjectName: string;
  classId: string;
  subjectCode: string;
  status?: string;
  enrollmentType?: "required" | "choice";
  choiceGroupName?: string;
  pickCount?: number;
  tuitionSharePercent?: number;
}) => api<AcademySubject>("/subjects", { method: "POST", body: JSON.stringify(body) });

/** Create standard core subjects for a class (English, Maths, Sciences, …). Idempotent. */
export const createStandardSubjects = (classId: string) =>
  api<{
    created: number;
    skipped: number;
    subjects: AcademySubject[];
  }>(`/classes/${classId}/subjects/defaults`, { method: "POST" });

/** Apply default subject-share rates to all subjects in the class. */
export const applySubjectSalaryWeights = (classId: string) =>
  api<{
    updated: number;
    subjects: AcademySubject[];
    salariesRecalculated?: number;
  }>(`/classes/${classId}/subjects/apply-salary-weights`, { method: "POST" });

export const updateAcademySubject = (
  id: string,
  body: Partial<AcademySubject> & {
    enrollmentType?: "required" | "choice";
    choiceGroupName?: string;
    pickCount?: number;
    tuitionSharePercent?: number;
  },
) => api<AcademySubject>(`/subjects/${id}`, { method: "PATCH", body: JSON.stringify(body) });

export const deleteAcademySubject = (id: string) =>
  api<{ deleted: boolean }>(`/subjects/${id}`, { method: "DELETE" });

// Fee structure
export const fetchAllFeeStructures = (params?: { status?: string; classId?: string }) => {
  const q = new URLSearchParams();
  if (params?.status) q.set("status", params.status);
  if (params?.classId) q.set("classId", params.classId);
  const qs = q.toString();
  return api<AcademyFeeStructure[]>(`/fee-structures${qs ? `?${qs}` : ""}`);
};

export const fetchFeeStructureByClass = (classId: string) =>
  api<AcademyFeeStructure | null>(`/fee-structures/class/${classId}`);

export const createFeeStructure = (body: {
  classId: string;
  perSubjectFee: number;
  fullPackageFee: number;
  admissionFee: number;
}) => api<AcademyFeeStructure>("/fee-structures", { method: "POST", body: JSON.stringify(body) });

export const updateFeeStructure = (id: string, body: Partial<AcademyFeeStructure>) =>
  api<AcademyFeeStructure>(`/fee-structures/${id}`, { method: "PATCH", body: JSON.stringify(body) });

export const deleteFeeStructure = (id: string) =>
  api<{ deleted: boolean }>(`/fee-structures/${id}`, { method: "DELETE" });

export interface AdditionalChargeRef {
  _id: string;
  className?: string;
  sectionName?: string;
  studentName?: string;
  studentId?: string;
}

export interface AdditionalCharge {
  _id: string;
  name: string;
  amount: number;
  frequency: "every_month" | "selected_months";
  months: number[];
  applicability: "all" | "class" | "students";
  classIds: AdditionalChargeRef[] | string[];
  sectionIds: AdditionalChargeRef[] | string[];
  studentIds: AdditionalChargeRef[] | string[];
  status: "active" | "inactive";
}

export const fetchAdditionalCharges = () => api<AdditionalCharge[]>("/additional-charges");

export const createAdditionalCharge = (body: {
  name: string;
  amount: number;
  frequency: "every_month" | "selected_months";
  months?: number[];
  applicability: "all" | "class" | "students";
  classIds?: string[];
  sectionIds?: string[];
  studentIds?: string[];
  status?: "active" | "inactive";
}) => api<AdditionalCharge>("/additional-charges", { method: "POST", body: JSON.stringify(body) });

export const updateAdditionalCharge = (id: string, body: Partial<{
  name: string;
  amount: number;
  frequency: "every_month" | "selected_months";
  months: number[];
  applicability: "all" | "class" | "students";
  classIds: string[];
  sectionIds: string[];
  studentIds: string[];
  status: "active" | "inactive";
}>) => api<AdditionalCharge>(`/additional-charges/${id}`, { method: "PATCH", body: JSON.stringify(body) });

export const deleteAdditionalCharge = (id: string) =>
  api<{ deleted: boolean }>(`/additional-charges/${id}`, { method: "DELETE" });

export const previewFees = (body: {
  classId: string;
  selectedSubjects: string[];
  isFullPackage: boolean;
  discountAmount?: number;
  monthlyFeeDiscount?: number;
  admissionFeeDiscount?: number;
}) =>
  api<FeePreview>("/fee-structures/preview", { method: "POST", body: JSON.stringify(body) });

// Students
export const fetchAcademyStudents = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
  classId?: string;
  sectionId?: string;
  status?: string;
  sessionId?: string;
  /** List every pending-fee student before the rest (Students and Register students). */
  pendingFirst?: boolean;
}) => {
  const q = new URLSearchParams();
  if (params?.page) q.set("page", String(params.page));
  if (params?.limit) q.set("limit", String(params.limit));
  if (params?.search) q.set("search", params.search);
  if (params?.classId) q.set("classId", params.classId);
  if (params?.sectionId) q.set("sectionId", params.sectionId);
  if (params?.status) q.set("status", params.status);
  if (params?.sessionId) q.set("sessionId", params.sessionId);
  if (params?.pendingFirst) q.set("pendingFirst", "1");
  const res = await authedFetch(`/student-management/students?${q}`);
  const body = await parseJson<{
    success?: boolean;
    data?: AcademyStudent[];
    pagination?: Pagination;
    message?: string;
  }>(res);
  if (!res.ok) throw new Error(body.message || "Failed to load students");
  return { students: body.data || [], pagination: body.pagination };
};

export const registerAcademyStudent = (body: AcademyStudentRegisterBody) =>
  api<AcademyStudent>("/students", { method: "POST", body: JSON.stringify(body) });

export const registerProvisionalStudent = (body: AcademyStudentProvisionalBody) =>
  api<AcademyStudent>("/students/provisional", { method: "POST", body: JSON.stringify(body) });

export async function registerDirectAcademyStudent(body: AcademyStudentDirectRegisterBody) {
  const res = await authedFetch("/student-management/students/direct", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const parsed = await parseJson<{
    success?: boolean;
    data?: AcademyStudent;
    credentials?: AcademyStudentActivateResult["credentials"];
    message?: string;
  }>(res);
  if (!res.ok) throw new Error(parsed.message || `Registration failed (${res.status})`);
  return { student: parsed.data!, credentials: parsed.credentials! };
}

export async function activateAcademyStudent(id: string, body: AcademyStudentActivateBody) {
  const res = await authedFetch(`/student-management/students/${id}/activate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const parsed = await parseJson<{
    success?: boolean;
    data?: AcademyStudent;
    credentials?: AcademyStudentActivateResult["credentials"];
    message?: string;
  }>(res);
  if (!res.ok) throw new Error(parsed.message || `Activation failed (${res.status})`);
  return { student: parsed.data!, credentials: parsed.credentials! };
}

export type EnrollmentVoucherBody = {
  classId?: string;
  disciplineId?: string;
  selectedSubjects: string[];
  isFullPackage: boolean;
  discountAmount?: number;
  monthlyFeeDiscount?: number;
  admissionFeeDiscount?: number;
  studentName?: string;
  fatherName?: string;
  phone?: string;
  gender?: string;
  paymentDate?: string;
  feeReliefType?: "" | "concession" | "exemption";
  concessionCategory?: string;
  concessionPercent?: number;
  exemptionRemarks?: string;
};

export type EnrollmentVoucherResult = {
  student: AcademyStudent;
  voucher: AcademyFeeRecord | null;
  fees: FeePreview;
};

export async function prepareEnrollmentVoucher(id: string, body: EnrollmentVoucherBody) {
  const res = await authedFetch(`/student-management/students/${id}/enrollment-voucher`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const parsed = await parseJson<{
    success?: boolean;
    data?: AcademyStudent;
    voucher?: AcademyFeeRecord | null;
    fees?: FeePreview;
    message?: string;
  }>(res);
  if (!res.ok) throw new Error(parsed.message || `Could not generate voucher (${res.status})`);
  return {
    student: parsed.data!,
    voucher: parsed.voucher ?? null,
    fees: parsed.fees!,
  } satisfies EnrollmentVoucherResult;
}

export type AssignSectionBody = {
  sectionId: string;
  classId?: string;
  studentName?: string;
  fatherName?: string;
  phone?: string;
  gender?: string;
  guardianName?: string;
};

export async function assignSectionAfterPayment(id: string, body: AssignSectionBody) {
  const res = await authedFetch(`/student-management/students/${id}/assign-section`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const parsed = await parseJson<{
    success?: boolean;
    data?: AcademyStudent;
    credentials?: AcademyStudentActivateResult["credentials"];
    message?: string;
  }>(res);
  if (!res.ok) throw new Error(parsed.message || `Section assignment failed (${res.status})`);
  return { student: parsed.data!, credentials: parsed.credentials! };
}

export type ChangeSectionBody = {
  sectionId: string;
  /** Kept for backward compatibility; server always preserves saved subjects/discipline. */
  selectedSubjects?: string[];
  isFullPackage?: boolean;
  notes?: string;
};

/** Move an active student to another section in the same class. */
export async function changeStudentSection(id: string, body: ChangeSectionBody) {
  const res = await authedFetch(`/student-management/students/${id}/change-section`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const parsed = await parseJson<{
    success?: boolean;
    data?: AcademyStudent;
    meta?: { previousSectionId?: string | null; newSectionId?: string };
    message?: string;
  }>(res);
  if (!res.ok) throw new Error(parsed.message || `Section change failed (${res.status})`);
  return { student: parsed.data!, meta: parsed.meta };
}

export type ParentPortalProvisionRow = {
  studentMongoId: string;
  studentId: string;
  studentName: string;
  parentEmail: string;
  parentPassword: string;
  /** Student mobile — used for free WhatsApp credential share. */
  phone?: string;
  parentUserId?: string;
  credentialsWhatsAppSentAt?: string | null;
  created: boolean;
};

export type ParentPortalProvisionResult = {
  total: number;
  createdCount: number;
  updatedCount: number;
  defaultPassword: string;
  rows: ParentPortalProvisionRow[];
};

export async function provisionParentPortals(): Promise<ParentPortalProvisionResult> {
  const res = await authedFetch(`/student-management/students/provision-parent-portals`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });
  const parsed = await parseJson<{
    success?: boolean;
    data?: ParentPortalProvisionResult;
    message?: string;
  }>(res);
  if (!res.ok) throw new Error(parsed.message || `Provision failed (${res.status})`);
  if (!parsed.data) throw new Error("Invalid provision response");
  return parsed.data;
}

export const updateAcademyStudent = (id: string, body: Record<string, unknown>) =>
  api<AcademyStudent>(`/students/${id}`, { method: "PATCH", body: JSON.stringify(body) });

export async function uploadAcademyStudentPhoto(studentId: string, file: File): Promise<AcademyStudent> {
  const fd = new FormData();
  fd.append("photo", file);
  const res = await authedFetch(`/student-management/students/${studentId}/photo`, {
    method: "POST",
    body: fd,
  });
  const body = await parseJson<{ success?: boolean; data?: AcademyStudent; message?: string }>(res);
  if (!res.ok) throw new Error(body.message || "Photo upload failed");
  if (!body.data) throw new Error("Invalid photo upload response");
  return body.data;
}

export const getAcademyStudent = (id: string) => api<AcademyStudent>(`/students/${id}`);

export const getAcademyStudentRecord = (id: string) =>
  api<AcademyStudentRecord>(`/students/${id}/record`);

export const deleteAcademyStudent = (id: string) =>
  api<{ deleted: boolean; studentId?: string }>(`/students/${id}`, { method: "DELETE" });

export type StudentExportFormat = "xlsx" | "pdf" | "csv";
export type StudentExportReportType = "list" | "contact" | "enrolled";

export const exportStudents = async (
  params?: {
    search?: string;
    classId?: string;
    sectionId?: string;
    status?: string;
    sessionId?: string;
    reportType?: StudentExportReportType;
  },
  format: StudentExportFormat = "xlsx",
) => {
  const q = new URLSearchParams();
  q.set("format", format);
  if (params?.search) q.set("search", params.search);
  if (params?.classId) q.set("classId", params.classId);
  if (params?.sectionId) q.set("sectionId", params.sectionId);
  if (params?.status) q.set("status", params.status);
  if (params?.sessionId) q.set("sessionId", params.sessionId);
  if (params?.reportType && params.reportType !== "list") {
    q.set("reportType", params.reportType);
  }
  const res = await authedFetch(`/student-management/students/export?${q}`, { method: "GET" });
  if (!res.ok) {
    let message = "Export failed";
    try {
      const body = (await res.json()) as { message?: string };
      if (body?.message) message = body.message;
    } catch {
      /* ignore non-JSON error bodies */
    }
    throw new Error(message);
  }
  return res.blob();
};

/** @deprecated Use exportStudents(params, "csv") */
export const exportStudentsCsv = (params?: {
  search?: string;
  classId?: string;
  status?: string;
  sessionId?: string;
}) => exportStudents(params, "csv");

export interface AcademyFeeSummary {
  recordsCount: number;
  totalPaid: number;
  totalPending: number;
  totalAmount: number;
  byStatus: { pending: number; paid: number; overdue: number; waived: number };
  /** Paid / outstanding per fee type (monthly = tuition). */
  byFeeType?: Record<
    "monthly" | "admission" | "stationery",
    { paid: number; pending: number; paidCount: number; pendingCount: number }
  >;
  activeStudents: number;
  previous?: {
    month: number;
    year: number;
    totalPaid: number;
    totalPending: number;
    recordsCount: number;
  } | null;
  trends?: {
    paid: number[];
    pending: number[];
    records: number[];
  };
  oldestPending?: {
    month: number | null;
    year: number | null;
    feeType: string;
    ageMonths: number | null;
  } | null;
}

// Fees
export const fetchAcademyFees = async (params?: {
  page?: number;
  limit?: number;
  status?: string;
  feeType?: string;
  classId?: string;
  sectionId?: string;
  studentId?: string;
  month?: number;
  year?: number;
  sessionId?: string;
  /** Billing-month range (YYYY-MM-DD dates). */
  periodFrom?: string;
  periodTo?: string;
  search?: string;
  dateFrom?: string;
  dateTo?: string;
}) => {
  const q = new URLSearchParams();
  if (params?.page) q.set("page", String(params.page));
  if (params?.limit) q.set("limit", String(params.limit));
  if (params?.status) q.set("status", params.status);
  if (params?.feeType) q.set("feeType", params.feeType);
  if (params?.classId) q.set("classId", params.classId);
  if (params?.sectionId) q.set("sectionId", params.sectionId);
  if (params?.studentId) q.set("studentId", params.studentId);
  if (params?.month) q.set("month", String(params.month));
  if (params?.year) q.set("year", String(params.year));
  if (params?.sessionId) q.set("sessionId", params.sessionId);
  if (params?.periodFrom) q.set("periodFrom", params.periodFrom);
  if (params?.periodTo) q.set("periodTo", params.periodTo);
  if (params?.search) q.set("search", params.search);
  if (params?.dateFrom) q.set("dateFrom", params.dateFrom);
  if (params?.dateTo) q.set("dateTo", params.dateTo);
  const res = await authedFetch(`/student-management/fees?${q}`);
  const body = await parseJson<{
    success?: boolean;
    data?: AcademyFeeRecord[];
    pagination?: Pagination;
    message?: string;
  }>(res);
  if (!res.ok) throw new Error(body.message || "Failed to load fees");
  return { records: body.data || [], pagination: body.pagination };
};

export const fetchAcademyFeeSummary = (params?: {
  month?: number;
  year?: number;
  classId?: string;
  sectionId?: string;
  studentId?: string;
  sessionId?: string;
  /** Paid date range (Paid tab). */
  dateFrom?: string;
  dateTo?: string;
  /** Billing-month range (YYYY-MM-DD dates). */
  periodFrom?: string;
  periodTo?: string;
}) => {
  const q = new URLSearchParams();
  if (params?.month) q.set("month", String(params.month));
  if (params?.year) q.set("year", String(params.year));
  if (params?.classId) q.set("classId", params.classId);
  if (params?.sectionId) q.set("sectionId", params.sectionId);
  if (params?.studentId) q.set("studentId", params.studentId);
  if (params?.sessionId) q.set("sessionId", params.sessionId);
  if (params?.dateFrom) q.set("dateFrom", params.dateFrom);
  if (params?.dateTo) q.set("dateTo", params.dateTo);
  if (params?.periodFrom) q.set("periodFrom", params.periodFrom);
  if (params?.periodTo) q.set("periodTo", params.periodTo);
  const qs = q.toString();
  return api<AcademyFeeSummary>(`/fees/summary${qs ? `?${qs}` : ""}`);
};

export type DashboardOverview = {
  generatedAt: string;
  today: string;
  period: { month: number; year: number };
  kpis: {
    activeStudents: number;
    inactiveStudents: number;
    pendingAdmissions: number;
    teacherCount: number;
    accountantCount: number;
    staffCount: number;
    classCount: number;
    sectionCount: number;
    subjectCount: number;
    feesCollectedAll: number;
    feesOutstandingAll: number;
    feesCollectedMonth: number;
    feesOutstandingMonth: number;
    feeVouchersMonth: number;
    expensesMonth: number;
    salaryPendingMonth: number;
    salaryPaidMonth: number;
    netCashMonth: number;
    defaulterCount: number;
    defaulterOutstanding: number;
    presentToday: number;
    lateToday: number;
    absentToday: number;
    leaveToday: number;
    unmarkedToday: number;
    staffPresentToday: number;
    staffAbsentToday: number;
    upcomingExamsCount: number;
    attendanceRateToday: number | null;
  };
  charts: {
    monthlyTrends: {
      label: string;
      month: number;
      year: number;
      feesCollected: number;
      feesPending: number;
      expenses: number;
      salaryPaid: number;
      salaryPending: number;
      attendancePresent: number;
      attendanceAbsent: number;
      attendanceLate: number;
      attendanceLeave: number;
      enrollments: number;
    }[];
    feeStatusMonth: { name: string; value: number; count: number }[];
    attendanceToday: { name: string; value: number }[];
    expensesByCategory: { category: string; name?: string; total: number; count: number }[];
    studentsByClass: { classId: string | null; className: string; count: number }[];
    genderDistribution: { name: string; value: number }[];
    feesByClass?: {
      classId: string | null;
      className: string;
      assessed: number;
      collected: number;
      outstanding: number;
      pct: number;
    }[];
    paymentMethods?: { key: string; name: string; amount: number; count: number }[];
    revenueByFeeType?: {
      label: string;
      month: number;
      year: number;
      monthly: number;
      admission: number;
      stationery: number;
    }[];
    agingBuckets?: { label: string; amount: number; students: number }[];
    studentPaymentStatus?: { name: string; students: number; pct: number }[];
  };
  widgets: {
    upcomingExams: {
      id: string;
      title: string;
      type?: string;
      status: string;
      startDate: string;
      endDate?: string;
      className: string;
    }[];
    upcomingBirthdays: {
      id: string;
      name: string;
      studentId: string;
      className: string;
      dateOfBirth: string;
      nextBirthday: string;
      daysUntil: number;
      isToday: boolean;
    }[];
    recentAdmissions: {
      id: string;
      name: string;
      studentId: string;
      status: string;
      className: string;
      at: string;
    }[];
    recentPayments: {
      id: string;
      amount: number;
      paidAt: string;
      feeType: string;
      month: number;
      year: number;
      voucherNumber: string;
      paymentMethod?: string;
      studentName: string;
      studentId: string;
    }[];
    recentExpenses?: {
      id: string;
      title: string;
      amount: number;
      expenseDate: string;
      category: string;
      categoryName?: string;
      paymentMethod: string;
      vendor: string;
      status: string;
    }[];
    recentSalaries?: {
      id: string;
      amount: number;
      month: number;
      year: number;
      status: string;
      paymentMethod: string;
      paidAt: string | null;
      staffName: string;
    }[];
    recentAnnouncements: {
      id: string;
      title: string;
      at: string;
      audience: string;
    }[];
  };
};

export const fetchDashboardOverview = (months = 6) =>
  api<DashboardOverview>(`/dashboard/overview?months=${months}`);

export type FinanceDashboardData = {
  range: { from: string; to: string };
  fees: {
    year: number;
    month: number;
    className: string;
    method: string;
    feeType: string;
    collected: number;
    pending: number;
    count: number;
  }[];
  expenses: {
    year: number;
    month: number;
    method: string;
    category: string;
    name: string;
    amount: number;
    count: number;
  }[];
  salaries: {
    year: number;
    month: number;
    method: string;
    amount: number;
    count: number;
  }[];
  paymentStatus: { className: string; name: string; students: number }[];
  aging: { className: string; label: string; amount: number; students: number }[];
  recentPayments: {
    id: string;
    amount: number;
    paidAt: string;
    feeType: string;
    month: number;
    year: number;
    voucherNumber: string;
    paymentMethod: string;
    studentName: string;
    studentId: string;
    className: string;
  }[];
  recentExpenses: {
    id: string;
    title: string;
    amount: number;
    expenseDate: string;
    category: string;
    categoryName?: string;
    paymentMethod: string;
    vendor: string;
    status: string;
  }[];
  recentSalaries: {
    id: string;
    amount: number;
    month: number;
    year: number;
    status: string;
    paymentMethod: string;
    paidAt: string | null;
    staffName: string;
  }[];
};

export const fetchFinanceDashboard = (from: string, to: string) =>
  api<FinanceDashboardData>(
    `/dashboard/finance?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
  );

export type BalanceSheetLine = {
  key?: string;
  label: string;
  amount: number;
  children?: { label: string; amount: number }[];
};

export type BalanceSheet = {
  generatedAt: string;
  brand: {
    name: string;
    legalName: string;
    tagline: string;
    address: string;
    phones: string[];
    email: string;
  };
  range: { from: string; to: string };
  assets: { current: BalanceSheetLine[]; total: number };
  liabilities: { current: BalanceSheetLine[]; total: number };
  fund: { opening: number; surplus: number; closing: number };
  totalLiabilitiesAndFund: number;
  balanced: boolean;
  incomeStatement: {
    income: BalanceSheetLine[];
    totalIncome: number;
    expenditure: BalanceSheetLine[];
    totalExpenditure: number;
    surplus: number;
  };
  cashFlow: {
    opening: number;
    receipts: number;
    salaryPayments: number;
    expensePayments: number;
    advancesGiven?: number;
    loansGiven?: number;
    advanceRepaidCash?: number;
    closing: number;
  };
  notes: {
    plannedExpenses: { amount: number; count: number };
    waivedFees: { amount: number; count: number };
  };
};

export const fetchBalanceSheet = (from: string, to: string, sessionId?: string) => {
  const q = new URLSearchParams({ from, to });
  if (sessionId) q.set("sessionId", sessionId);
  return api<BalanceSheet>(`/finance/balance-sheet?${q}`);
};

export type OpeningBalance = { amount: number; asOf: string; sessionId?: string; sessionName?: string };

export const fetchOpeningBalance = (sessionId: string) =>
  api<OpeningBalance | null>(`/finance/opening-balance?sessionId=${encodeURIComponent(sessionId)}`);

export const saveOpeningBalance = (body: { amount: number; sessionId: string; asOf?: string }) =>
  api<OpeningBalance>("/finance/opening-balance", {
    method: "PUT",
    body: JSON.stringify(body),
  });

export async function fetchBalanceSheetPdf(from: string, to: string, sessionId?: string) {
  const q = new URLSearchParams({ from, to });
  if (sessionId) q.set("sessionId", sessionId);
  const res = await authedFetch(`/student-management/finance/balance-sheet.pdf?${q}`);
  if (!res.ok) {
    const body = await parseJson<{ message?: string }>(res);
    throw new Error(body.message || "Failed to load balance sheet");
  }
  return res.blob();
}

export interface DiscountReportStaffSummary {
  staffId: string | null;
  staffName: string;
  staffEmail: string;
  studentCount: number;
  monthlyDiscount: number;
  admissionDiscount: number;
  legacyDiscount: number;
  totalDiscount: number;
}

export interface CollectionAdjustmentRow {
  feeRecordId: string;
  studentId?: string;
  studentCode: string;
  studentName: string;
  className: string;
  month: number;
  year: number;
  feeType: AcademyFeeRecord["feeType"];
  status: AcademyFeeRecord["status"];
  kind: FeeAdjustmentKind;
  kindLabel: string;
  reason: string;
  originalAmount: number;
  /** Signed: negative reduced the fee. */
  adjustmentAmount: number;
  finalAmount: number;
  by: { name: string; email: string } | null;
  at?: string;
}

/** Adjustments given in the Collect Fee modal (stored on fee records). */
export interface CollectionAdjustmentsReport {
  count: number;
  totalReduced: number;
  totalAdded: number;
  netChange: number;
  byKind: { kind: FeeAdjustmentKind; label: string; count: number; amount: number }[];
  byStaff: { staffName: string; staffEmail: string; count: number; amount: number }[];
  items: CollectionAdjustmentRow[];
}

export interface DiscountReportSummary {
  collectionAdjustments?: CollectionAdjustmentsReport;
  studentCount: number;
  totalMonthlyDiscount: number;
  totalAdmissionDiscount: number;
  totalLegacyDiscount: number;
  totalDiscount: number;
  monthlyOnlyCount: number;
  admissionOnlyCount: number;
  bothCount: number;
  legacyCount: number;
  byStaff: DiscountReportStaffSummary[];
  concessionCount?: number;
  exemptionCount?: number;
  totalConcessionAmount?: number;
  totalExemptionAmount?: number;
  legacyReliefCount?: number;
  totalLegacyReliefAmount?: number;
  byCategory?: { concessionCategory: string; name: string; studentCount: number; monthlyAmount: number }[];
}

/** Tuition relief description returned by reports, exports and the student record. */
export interface FeeReliefInfo {
  /** "legacy" = old monthly discount with no category / reason (amount kept as is). */
  feeReliefType: "" | "concession" | "exemption" | "legacy";
  reliefTypeLabel: string;
  concessionCategory: string;
  concessionCategoryName: string;
  concessionPercent: number;
  exemptionRemarks: string;
  reliefAmount: number;
  /** Discount / current monthly fee, display only. */
  indicativePercent?: number;
  /** Staff-facing label. */
  reliefLabel: string;
  /** Parent / printed label (a legacy discount is just "Discount"). */
  publicLabel?: string;
}

export type DiscountReliefFilter = "" | "concession" | "exemption" | "legacy" | "none";

export interface DiscountReportRow {
  _id: string;
  studentId: string;
  studentName: string;
  fatherName: string;
  className: string;
  classId?: string;
  monthlyFeeDiscount: number;
  admissionFeeDiscount: number;
  discountAmount: number;
  totalDiscount: number;
  discountType: "monthly_only" | "admission_only" | "both" | "legacy_combined" | "none";
  enrolledAt?: string;
  grantedBy?: { _id: string; name: string; email: string } | null;
}

export type DiscountReportItem = DiscountReportRow & Partial<FeeReliefInfo>;

export const fetchDiscountReport = async (params?: {
  page?: number;
  limit?: number;
  classId?: string;
  search?: string;
  from?: string;
  to?: string;
  reliefType?: DiscountReliefFilter;
  concessionCategory?: string;
}) => {
  const q = new URLSearchParams();
  if (params?.reliefType) q.set("reliefType", params.reliefType);
  if (params?.concessionCategory) q.set("concessionCategory", params.concessionCategory);
  if (params?.page) q.set("page", String(params.page));
  if (params?.limit) q.set("limit", String(params.limit));
  if (params?.classId) q.set("classId", params.classId);
  if (params?.search) q.set("search", params.search);
  if (params?.from) q.set("from", params.from);
  if (params?.to) q.set("to", params.to);
  const res = await authedFetch(`/student-management/students/discount-report?${q}`);
  const body = await parseJson<{
    success?: boolean;
    data?: DiscountReportItem[];
    summary?: DiscountReportSummary;
    pagination?: Pagination;
    message?: string;
  }>(res);
  if (!res.ok) throw new Error(body.message || "Failed to load discount report");
  return {
    items: body.data || [],
    summary: body.summary,
    pagination: body.pagination,
  };
};

export const generateMonthlyFees = (body: { month: number; year: number; classId?: string }) =>
  api<{ created: number; skipped: number; repaired?: number }>("/fees/generate", {
    method: "POST",
    body: JSON.stringify(body),
  });

/** Adds stationery onto the monthly fee challan (component line), not a separate record. */
export const addStationeryCharge = (body: {
  studentId: string;
  amount: number;
  month?: number;
  year?: number;
  notes?: string;
}) =>
  api<AcademyFeeRecord>("/fees/stationery", {
    method: "POST",
    body: JSON.stringify(body),
  });

/** Merge separately created stationery challans into monthly fees (waives orphans, does not delete). */
export const resyncSeparateFeeCharges = (body?: {
  studentId?: string;
  classId?: string;
  sessionId?: string;
  month?: number;
  year?: number;
}) =>
  api<{
    groups: number;
    merged: number;
    skipped: number;
    waivedRecords: number;
    amountMerged: number;
    createdMonthly: number;
  }>("/fees/resync-charges", {
    method: "POST",
    body: JSON.stringify(body || {}),
  });

export const payAcademyFee = (
  id: string,
  body?: { paymentMethod?: string; paymentSlipNumber?: string; notes?: string; paidAt?: string }
) => api<AcademyFeeRecord>(`/fees/${id}/pay`, { method: "PATCH", body: JSON.stringify(body || {}) });

export async function updateAcademyFee(
  id: string,
  body: {
    amount?: number;
    notes?: string;
    dueDate?: string | null;
    status?: "pending" | "overdue" | "waived";
    paymentMethod?: string;
    paymentSlipNumber?: string;
    paidAt?: string;
    slip?: File | null;
  }
) {
  const fd = new FormData();
  if (body.amount !== undefined) fd.append("amount", String(body.amount));
  if (body.notes !== undefined) fd.append("notes", body.notes);
  if (body.dueDate !== undefined) fd.append("dueDate", body.dueDate ?? "");
  if (body.status !== undefined) fd.append("status", body.status);
  if (body.paymentMethod !== undefined) fd.append("paymentMethod", body.paymentMethod);
  if (body.paymentSlipNumber !== undefined) fd.append("paymentSlipNumber", body.paymentSlipNumber);
  if (body.paidAt !== undefined) fd.append("paidAt", body.paidAt);
  if (body.slip) fd.append("slip", body.slip);
  const res = await authedFetch(`/student-management/fees/${id}`, {
    method: "PATCH",
    body: fd,
  });
  const parsed = await parseJson<{
    success?: boolean;
    data?: AcademyFeeRecord;
    message?: string;
  }>(res);
  if (!res.ok) throw new Error(parsed.message || `Update failed (${res.status})`);
  if (!parsed.data) throw new Error("Update failed");
  return parsed.data;
}

export type FeeAdjustmentKind = "discount" | "partial_month" | "late_fine" | "other";

export interface FeePaymentAdjustment {
  feeRecordId: string;
  kind: FeeAdjustmentKind;
  /** Always positive; late_fine adds it, every other kind subtracts it. */
  amount: number;
  reason: string;
}

export interface AdvanceFeeMonth {
  month: number;
  year: number;
  status: "available" | "paid" | "waived";
  amount: number;
}

export interface AdvanceFeeQuote {
  student: { _id: string; studentId?: string; studentName: string; fatherName?: string };
  monthlyAmount: number;
  sessionName: string;
  months: AdvanceFeeMonth[];
  dues: { count: number; total: number };
  /** Still owed on the admission voucher; advance months open once this is 0. */
  admissionDue: number;
}

/** Upcoming months this student can pay now, with the fee of each. */
export const fetchAdvanceFeeQuote = (studentId: string) => api<AdvanceFeeQuote>(`/fees/advance/${studentId}`);

/** Collect upcoming months in full; creates their vouchers already paid. */
export async function payAdvanceFees(body: {
  studentId: string;
  months: { month: number; year: number }[];
  expectedTotal: number;
  paymentMethod: string;
  paymentSlipNumber?: string;
  notes?: string;
  paidAt: string;
  slip?: File | null;
  /** Charges ticked in the window (saved on the student; taken out of the agreed fee). */
  chargeIds?: string[];
}) {
  const fd = new FormData();
  fd.append("studentId", body.studentId);
  if (body.chargeIds) fd.append("chargeIds", JSON.stringify(body.chargeIds));
  fd.append("months", JSON.stringify(body.months));
  fd.append("expectedTotal", String(body.expectedTotal));
  fd.append("paymentMethod", body.paymentMethod);
  fd.append("paidAt", body.paidAt);
  if (body.paymentSlipNumber) fd.append("paymentSlipNumber", body.paymentSlipNumber);
  if (body.notes) fd.append("notes", body.notes);
  if (body.slip) fd.append("slip", body.slip);
  const res = await authedFetch(`/student-management/fees/advance`, { method: "POST", body: fd });
  const parsed = await parseJson<{
    data?: { paid: number; total: number; records: AcademyFeeRecord[] };
    message?: string;
  }>(res);
  if (!res.ok || !parsed.data) throw new Error(parsed.message || `Payment failed (${res.status})`);
  return parsed.data;
}

export async function payAcademyFees(body: {
  feeRecordIds: string[];
  adjustments?: FeePaymentAdjustment[];
  /** Cash received now; less than the total due records an installment. */
  amountReceived?: number;
  paymentMethod?: string;
  paymentSlipNumber?: string;
  notes?: string;
  paidAt?: string;
  slip?: File | null;
}) {
  const fd = new FormData();
  fd.append("feeRecordIds", JSON.stringify(body.feeRecordIds));
  if (body.adjustments?.length) fd.append("adjustments", JSON.stringify(body.adjustments));
  if (body.amountReceived !== undefined) fd.append("amountReceived", String(body.amountReceived));
  if (body.paymentMethod) fd.append("paymentMethod", body.paymentMethod);
  if (body.paymentSlipNumber !== undefined) fd.append("paymentSlipNumber", body.paymentSlipNumber);
  if (body.notes) fd.append("notes", body.notes);
  if (body.paidAt) fd.append("paidAt", body.paidAt);
  if (body.slip) fd.append("slip", body.slip);
  const res = await authedFetch(`/student-management/fees/pay`, {
    method: "POST",
    body: fd,
  });
  const parsed = await parseJson<{
    success?: boolean;
    data?: {
      paid: number;
      partial?: number;
      total: number;
      balanceLeft?: number;
      records?: AcademyFeeRecord[];
    };
    needsSectionAssignment?: boolean;
    studentId?: string;
    message?: string;
  }>(res);
  if (!res.ok) throw new Error(parsed.message || `Payment failed (${res.status})`);
  return {
    paid: parsed.data?.paid ?? 0,
    partial: parsed.data?.partial ?? 0,
    balanceLeft: parsed.data?.balanceLeft ?? 0,
    total: parsed.data?.total ?? 0,
    records: parsed.data?.records,
    needsSectionAssignment: Boolean(parsed.needsSectionAssignment),
    studentId: parsed.studentId ? String(parsed.studentId) : undefined,
  };
}

export const waiveAcademyFee = (id: string, reason: string) =>
  api<AcademyFeeRecord>(`/fees/${id}/waive`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });

export const unwaiveAcademyFee = (id: string, reason: string) =>
  api<AcademyFeeRecord>(`/fees/${id}/unwaive`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });

export const reverseAcademyFeePayment = (id: string, reason: string) =>
  api<AcademyFeeRecord>(`/fees/${id}/reverse`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });

export const refundAcademyFeePayment = (id: string, reason: string) =>
  api<AcademyFeeRecord>(`/fees/${id}/refund`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });

export async function transferAcademyFeePayment(
  id: string,
  body: { targetStudentId: string; targetFeeRecordId?: string; reason: string }
) {
  const res = await authedFetch(`/student-management/fees/${id}/transfer`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const parsed = await parseJson<{
    success?: boolean;
    data?: { from: AcademyFeeRecord; to: AcademyFeeRecord };
    needsSectionAssignment?: boolean;
    studentId?: string;
    message?: string;
  }>(res);
  if (!res.ok) throw new Error(parsed.message || `Transfer failed (${res.status})`);
  if (!parsed.data?.from || !parsed.data?.to) throw new Error("Transfer failed");
  return {
    from: parsed.data.from,
    to: parsed.data.to,
    needsSectionAssignment: Boolean(parsed.needsSectionAssignment),
    studentId: parsed.studentId ? String(parsed.studentId) : undefined,
  };
}

export type FeeReceiptSize = "a4" | "thermal";

export const fetchFeeReceiptPdf = async (id: string, size: FeeReceiptSize = "a4") => {
  const q = new URLSearchParams({ size });
  const res = await authedFetch(`/student-management/fees/${id}/receipt?${q}`);
  if (!res.ok) {
    const body = await parseJson<{ message?: string }>(res);
    throw new Error(body.message || "Failed to load receipt");
  }
  return res.blob();
};

async function openPdfForPrint(load: () => Promise<Blob>, downloadName: string) {
  const preview = window.open("about:blank", "_blank");
  try {
    const blob = await load();
    const url = URL.createObjectURL(blob);
    if (preview && !preview.closed) {
      preview.location.replace(url);
      window.setTimeout(() => {
        try {
          preview.focus();
          preview.print();
        } catch {
          /* browser PDF viewer */
        }
      }, 800);
    } else {
      const a = document.createElement("a");
      a.href = url;
      a.download = downloadName;
      document.body.appendChild(a);
      a.click();
      a.remove();
    }
    window.setTimeout(() => URL.revokeObjectURL(url), 120_000);
  } catch (err) {
    preview?.close();
    throw err;
  }
}

export function printFeeReceipt(id: string, size: FeeReceiptSize = "a4") {
  return openPdfForPrint(
    () => fetchFeeReceiptPdf(id, size),
    size === "thermal" ? "fee-receipt-thermal.pdf" : "fee-receipt-a4.pdf"
  );
}

export const fetchFeeChallanPdf = async (
  studentId: string,
  size: FeeReceiptSize = "a4",
  months?: number,
  chargeIds?: string[]
) => {
  const q = new URLSearchParams({ size });
  if (months) q.set("months", String(months));
  // Only when callers pass chargeIds (including []) — staff print/pay flows.
  // Parents downloading as-is omit this so existing challan lines are not rewritten.
  if (chargeIds !== undefined) {
    q.set("chargeIds", chargeIds.join(","));
  }
  const res = await authedFetch(`/student-management/fees/challan/${studentId}?${q}`);
  if (!res.ok) {
    const body = await parseJson<{ message?: string }>(res);
    throw new Error(body.message || "Failed to load challan");
  }
  return res.blob();
};

/** Staff: remember that a WhatsApp fee reminder was sent to this student's parent. */
export const markFeeReminderSent = (studentId: string) =>
  api<{ feeReminderSentAt: string; feeReminderSentByName: string }>(
    `/fees/defaulters/${studentId}/reminder-sent`,
    { method: "POST" },
  );

/** Staff: 7-day public link to the student's unpaid challan (for the WhatsApp fee reminder). */
export const createFeeChallanShareLink = async (studentId: string) => {
  const data = await api<{ token: string; expiresAt: string }>(
    `/fees/challan/${studentId}/share-link`,
    { method: "POST" },
  );
  const root = getApiRoot();
  const absRoot = /^https?:\/\//i.test(root)
    ? root
    : `${typeof window !== "undefined" ? window.location.origin : ""}${root}`;
  return { url: `${absRoot}/public/challan/${data.token}`, expiresAt: data.expiresAt };
};

export function printFeeChallan(
  studentId: string,
  size: FeeReceiptSize = "a4",
  months?: number,
  chargeIds?: string[]
) {
  const label = months ? `${months}m` : "unpaid";
  return openPdfForPrint(
    () => fetchFeeChallanPdf(studentId, size, months, chargeIds),
    size === "thermal" ? `fee-challan-${label}-thermal.pdf` : `fee-challan-${label}-a4.pdf`
  );
}

export const applyFeeCharges = (body: { feeRecordIds: string[]; chargeIds: string[] }) =>
  api<AcademyFeeRecord[]>("/fees/apply-charges", {
    method: "POST",
    body: JSON.stringify(body),
  });

export const fetchStudentFeeHistory = (studentId: string) =>
  api<{ student: AcademyStudent; records: AcademyFeeRecord[] }>(`/fees/student/${studentId}`);

export interface FeeDefaulter {
  studentId: string;
  totalDue: number;
  unpaidCount: number;
  overdueCount: number;
  pendingCount: number;
  oldestDueDate?: string;
  daysOverdue: number;
  className?: string | null;
  sectionName?: string | null;
  student: {
    _id: string;
    studentId: string;
    registrationNumber?: string;
    rollNumber?: string;
    studentName: string;
    fatherName: string;
    phone: string;
    classId?: string;
    sectionId?: string;
    /** Last WhatsApp fee reminder (Defaulters tab tick). */
    feeReminderSentAt?: string | null;
    feeReminderSentByName?: string | null;
  };
}

export interface FeeDefaultersSummary {
  defaulterCount: number;
  totalOutstanding: number;
  totalUnpaidVouchers: number;
  overdueVouchers: number;
}

export const fetchFeeDefaulters = async (params?: {
  page?: number;
  limit?: number;
  classId?: string;
  month?: number;
  year?: number;
  search?: string;
  sessionId?: string;
  /** Billing-month range (YYYY-MM-DD dates). */
  periodFrom?: string;
  periodTo?: string;
}) => {
  const q = new URLSearchParams();
  if (params?.page) q.set("page", String(params.page));
  if (params?.limit) q.set("limit", String(params.limit));
  if (params?.classId) q.set("classId", params.classId);
  if (params?.month) q.set("month", String(params.month));
  if (params?.year) q.set("year", String(params.year));
  if (params?.search) q.set("search", params.search);
  if (params?.sessionId) q.set("sessionId", params.sessionId);
  if (params?.periodFrom) q.set("periodFrom", params.periodFrom);
  if (params?.periodTo) q.set("periodTo", params.periodTo);
  const res = await authedFetch(`/student-management/fees/defaulters?${q}`);
  const body = await parseJson<{
    success?: boolean;
    data?: FeeDefaulter[];
    pagination?: Pagination;
    message?: string;
  }>(res);
  if (!res.ok) throw new Error(body.message || "Failed to load fee defaulters");
  return { defaulters: body.data || [], pagination: body.pagination };
};

export const fetchFeeDefaultersSummary = (params?: {
  classId?: string;
  month?: number;
  year?: number;
  sessionId?: string;
  /** Billing-month range (YYYY-MM-DD dates). */
  periodFrom?: string;
  periodTo?: string;
}) => {
  const q = new URLSearchParams();
  if (params?.classId) q.set("classId", params.classId);
  if (params?.month) q.set("month", String(params.month));
  if (params?.year) q.set("year", String(params.year));
  if (params?.sessionId) q.set("sessionId", params.sessionId);
  if (params?.periodFrom) q.set("periodFrom", params.periodFrom);
  if (params?.periodTo) q.set("periodTo", params.periodTo);
  const qs = q.toString();
  return api<FeeDefaultersSummary>(`/fees/defaulters/summary${qs ? `?${qs}` : ""}`);
};

export const exportFeeDefaultersCsv = async (params?: {
  classId?: string;
  month?: number;
  year?: number;
  search?: string;
  sessionId?: string;
  /** Billing-month range (YYYY-MM-DD dates). */
  periodFrom?: string;
  periodTo?: string;
}) => {
  const q = new URLSearchParams();
  if (params?.classId) q.set("classId", params.classId);
  if (params?.month) q.set("month", String(params.month));
  if (params?.year) q.set("year", String(params.year));
  if (params?.search) q.set("search", params.search);
  if (params?.sessionId) q.set("sessionId", params.sessionId);
  if (params?.periodFrom) q.set("periodFrom", params.periodFrom);
  if (params?.periodTo) q.set("periodTo", params.periodTo);
  const res = await authedFetch(`/student-management/fees/defaulters/export?${q}`, { method: "GET" });
  if (!res.ok) throw new Error("Export failed");
  return res.blob();
};

export type DefaulterReportFormat = "xlsx" | "pdf";

export const exportFeeDefaultersMonthWise = async (
  params?: {
    classId?: string;
    month?: number;
    year?: number;
    search?: string;
    sessionId?: string;
    /** Billing-month range (YYYY-MM-DD dates). */
    periodFrom?: string;
    periodTo?: string;
  },
  format: DefaulterReportFormat = "xlsx"
) => {
  const q = new URLSearchParams();
  q.set("format", format);
  if (params?.classId) q.set("classId", params.classId);
  if (params?.month) q.set("month", String(params.month));
  if (params?.year) q.set("year", String(params.year));
  if (params?.search) q.set("search", params.search);
  if (params?.sessionId) q.set("sessionId", params.sessionId);
  if (params?.periodFrom) q.set("periodFrom", params.periodFrom);
  if (params?.periodTo) q.set("periodTo", params.periodTo);
  const res = await authedFetch(`/student-management/fees/defaulters/export-month-wise?${q}`, { method: "GET" });
  if (!res.ok) throw new Error("Export failed");
  return res.blob();
};

export type PaidFeeExportParams = {
  classId?: string;
  month?: number;
  year?: number;
  search?: string;
  sessionId?: string;
  feeType?: "admission" | "monthly" | "stationery";
  dateFrom?: string;
  dateTo?: string;
  /** Billing-month range. Same meaning as the fee records date filter. */
  periodFrom?: string;
  periodTo?: string;
};

export const exportPaidFeesCsv = async (params?: PaidFeeExportParams) => {
  const q = new URLSearchParams();
  if (params?.classId) q.set("classId", params.classId);
  if (params?.month) q.set("month", String(params.month));
  if (params?.year) q.set("year", String(params.year));
  if (params?.search) q.set("search", params.search);
  if (params?.sessionId) q.set("sessionId", params.sessionId);
  if (params?.feeType) q.set("feeType", params.feeType);
  if (params?.dateFrom) q.set("dateFrom", params.dateFrom);
  if (params?.dateTo) q.set("dateTo", params.dateTo);
  if (params?.periodFrom) q.set("periodFrom", params.periodFrom);
  if (params?.periodTo) q.set("periodTo", params.periodTo);
  const res = await authedFetch(`/student-management/fees/paid/export?${q}`, { method: "GET" });
  if (!res.ok) throw new Error("Export failed");
  return res.blob();
};

export const exportPaidFeesReport = async (
  params?: PaidFeeExportParams,
  format: DefaulterReportFormat = "xlsx",
  variant: "details" | "summary" = "details"
) => {
  const q = new URLSearchParams();
  q.set("format", format);
  if (variant === "summary") q.set("variant", "summary");
  if (params?.classId) q.set("classId", params.classId);
  if (params?.month) q.set("month", String(params.month));
  if (params?.year) q.set("year", String(params.year));
  if (params?.search) q.set("search", params.search);
  if (params?.sessionId) q.set("sessionId", params.sessionId);
  if (params?.feeType) q.set("feeType", params.feeType);
  if (params?.dateFrom) q.set("dateFrom", params.dateFrom);
  if (params?.dateTo) q.set("dateTo", params.dateTo);
  if (params?.periodFrom) q.set("periodFrom", params.periodFrom);
  if (params?.periodTo) q.set("periodTo", params.periodTo);
  const res = await authedFetch(`/student-management/fees/paid/export-report?${q}`, { method: "GET" });
  if (!res.ok) throw new Error("Export failed");
  return res.blob();
};

export type ClassAccountsExportParams = {
  classId: string;
  sectionId: string;
  sessionId?: string;
};

export const exportClassAccountsReport = async (
  params: ClassAccountsExportParams,
  format: DefaulterReportFormat = "xlsx"
) => {
  const q = new URLSearchParams();
  q.set("format", format);
  q.set("classId", params.classId);
  q.set("sectionId", params.sectionId);
  if (params.sessionId) q.set("sessionId", params.sessionId);
  const res = await authedFetch(`/student-management/fees/class-accounts/export-report?${q}`, {
    method: "GET",
  });
  if (!res.ok) throw new Error("Export failed");
  return res.blob();
};

/** Class-wise Fee Collection Report — one row per class + section for one fee month. */
export const exportClassCollectionReport = async (
  params: { month: number; year: number; classId?: string; sessionId?: string },
  format: DefaulterReportFormat = "xlsx"
) => {
  const q = new URLSearchParams();
  q.set("format", format);
  q.set("month", String(params.month));
  q.set("year", String(params.year));
  if (params.classId) q.set("classId", params.classId);
  if (params.sessionId) q.set("sessionId", params.sessionId);
  const res = await authedFetch(`/student-management/fees/class-collection/export-report?${q}`, {
    method: "GET",
  });
  if (!res.ok) throw new Error("Export failed");
  return res.blob();
};

// Teacher / staff salary
export interface AcademySalaryStudentLine {
  studentId?: string;
  studentName?: string;
  rollNumber?: string;
  registrationNumber?: string;
  tuition?: number;
  isFullPackage?: boolean;
  subjectCount?: number;
  enrolment?: string;
  howCounted?: string;
  weight?: number;
  contribution?: number;
  mode?: "equal_split" | "full_share" | string;
}

export interface AcademySalaryBreakdownLine {
  subjectId?: string;
  subjectName?: string;
  className?: string;
  sectionName?: string;
  studentCount?: number;
  /** Sum of net monthly tuition in this pool (admission excluded). */
  monthlyTuitionTotal?: number;
  /** Subject share % of tuition (full-package weight). */
  tuitionSharePercent?: number;
  pool?: number;
  teacherCutPercent?: number;
  salary?: number;
  /** Per-student contribution lines for expanded / detail views. */
  students?: AcademySalaryStudentLine[];
}

export interface AcademySalaryDetailMeta {
  liveAmount?: number;
  storedAmount?: number;
  amountMatchesLive?: boolean;
  teacherPercentage?: number;
  formula?: string;
}

export interface AcademySalaryAttendanceCounts {
  totalClasses: number;
  present: number;
  late: number;
  absent: number;
  leave: number;
  attendancePercent: number;
}

export interface AcademySalaryAttendance {
  period: string;
  /** Per-class-period marks from the published timetable (absent until the teacher checks in). */
  classes: {
    sessionName: string;
    attendanceType: "class" | "daily";
    workingDaysCount: number;
    summary: AcademySalaryAttendanceCounts;
    byClass: (AcademySalaryAttendanceCounts & {
      className: string;
      sectionName: string;
      subjectName: string;
    })[];
    exceptions: { day: string; items: { status: string; label: string; classLabel: string }[] }[];
  } | null;
  /** Daily check-in marks (AI camera / manual). */
  daily: {
    totalDays: number;
    present: number;
    late: number;
    absent: number;
    half_day: number;
    leave: number;
  } | null;
}

export interface AcademySalaryClassAllocationLine {
  subjectId?: string;
  subjectName: string;
  className: string;
  sectionName: string;
  studentCount: number;
  periods: number;
  sharePercent: number;
  salary: number;
}

export interface AcademySalaryClassAllocation {
  /** periods = split by class periods this month; equal = split evenly. */
  basis: "periods" | "equal" | "none";
  lines: AcademySalaryClassAllocationLine[];
}

export interface AcademySalaryRecord {
  _id: string;
  staffId: {
    _id: string;
    name: string;
    email?: string;
    phone?: string;
    salary?: number;
    payType?: "fixed" | "percentage";
    salaryPercentage?: number;
    profileImage?: string;
    aiEmployeeId?: string;
    createdAt?: string;
    designation?: string;
    jobDescription?: string;
    canLogin?: boolean;
    role?: { name: string };
  } | string;
  month: number;
  year: number;
  /** Payable after attendance: baseAmount − attendanceDeduction + extraClassPay. */
  amount: number;
  /** Salary before attendance (missing on older vouchers — then amount is final). */
  baseAmount?: number;
  /** Missed classes (teachers) or full leave days (other staff), in PKR. */
  attendanceDeduction?: number;
  /** Extra / make-up / cover classes taken × per-class rate. */
  extraClassPay?: number;
  attendanceAdjustment?: {
    basis: "class" | "day";
    deduction: number;
    extraPay: number;
    monthClasses?: number;
    missedClasses?: number;
    takenClasses?: number;
    extraClasses?: number;
    perClass?: number;
    fullLeaveDays?: number;
    daysInMonth?: number;
    perDay?: number;
  } | null;
  payType?: "fixed" | "percentage";
  salaryPercentage?: number;
  calculationSource?: "fixed" | "tuition_pool" | "manual";
  calculationBreakdown?: AcademySalaryBreakdownLine[];
  status: "pending" | "paid" | "cancelled";
  dueDate?: string;
  paidAt?: string;
  voucherNumber?: string;
  paymentMethod?: string;
  notes?: string;
  /** Advance / loan recovery taken from this voucher. */
  advanceDeductions?: { advanceId: string; type: "advance" | "loan"; amount: number }[];
  advanceDeductionTotal?: number;
  /** true = deduction was set by hand on this voucher. */
  advanceDeductionManual?: boolean;
  /** amount − advanceDeductionTotal. Use salaryNetAmount() — older vouchers lack it. */
  netAmount?: number;
  detailMeta?: AcademySalaryDetailMeta;
  /** Detail endpoint only. */
  attendance?: AcademySalaryAttendance;
  /** Detail endpoint only — fixed pay divided across the teacher's classes. */
  classAllocation?: AcademySalaryClassAllocation;
  createdAt?: string;
}

export interface AcademySalarySummary {
  recordsCount: number;
  totalPaid: number;
  totalPending: number;
  /** Advance / loan recovered through paid vouchers. */
  totalAdvanceDeducted?: number;
  byStatus: { pending: number; paid: number; cancelled: number };
  activeStaff: number;
}

export const fetchAcademySalaries = async (params?: {
  page?: number;
  limit?: number;
  status?: string;
  month?: number;
  year?: number;
  roleName?: string;
  staffId?: string;
  search?: string;
}) => {
  const q = new URLSearchParams();
  if (params?.page) q.set("page", String(params.page));
  if (params?.limit) q.set("limit", String(params.limit));
  if (params?.status) q.set("status", params.status);
  if (params?.month) q.set("month", String(params.month));
  if (params?.year) q.set("year", String(params.year));
  if (params?.roleName) q.set("roleName", params.roleName);
  if (params?.staffId) q.set("staffId", params.staffId);
  if (params?.search) q.set("search", params.search);
  const res = await authedFetch(`/student-management/salaries?${q}`);
  const body = await parseJson<{
    success?: boolean;
    data?: AcademySalaryRecord[];
    pagination?: Pagination;
    message?: string;
  }>(res);
  if (!res.ok) throw new Error(body.message || "Failed to load salaries");
  return { records: body.data || [], pagination: body.pagination };
};

export const fetchAcademySalarySummary = (params?: {
  month?: number;
  year?: number;
  roleName?: string;
  staffId?: string;
}) => {
  const q = new URLSearchParams();
  if (params?.month) q.set("month", String(params.month));
  if (params?.year) q.set("year", String(params.year));
  if (params?.roleName) q.set("roleName", params.roleName);
  if (params?.staffId) q.set("staffId", params.staffId);
  const qs = q.toString();
  return api<AcademySalarySummary>(`/salaries/summary${qs ? `?${qs}` : ""}`);
};

export const fetchAcademySalary = (id: string) =>
  api<AcademySalaryRecord>(`/salaries/${id}`);

export const generateMonthlySalaries = (body: {
  month: number;
  year: number;
  roleName?: "teacher" | "accountant" | "non_teaching_staff";
}) =>
  api<{ created: number; skipped: number }>("/salaries/generate", {
    method: "POST",
    body: JSON.stringify(body),
  });

/** Recompute pending percentage vouchers from tuition × subject share × teacher %. */
export const recalculatePercentageSalaries = (body: {
  month: number;
  year: number;
  roleName?: "teacher" | "accountant" | "non_teaching_staff";
}) =>
  api<{ updated: number; skipped: number }>("/salaries/recalculate", {
    method: "POST",
    body: JSON.stringify(body),
  });

export const payAcademySalary = (
  id: string,
  body?: { paymentMethod?: string; notes?: string; amount?: number }
) =>
  api<AcademySalaryRecord>(`/salaries/${id}/pay`, { method: "PATCH", body: JSON.stringify(body || {}) });

export const payAcademySalariesBulk = (body: {
  ids: string[];
  paymentMethod?: string;
  notes?: string;
}) =>
  api<{
    paid: number;
    skipped: number;
    totalAmount: number;
    errors: { id: string; reason: string }[];
  }>("/salaries/pay-bulk", {
    method: "POST",
    body: JSON.stringify(body),
  });

export type SalaryReportFormat = "xlsx" | "pdf";

export type StaffAdvanceReportKind = "list" | "repayments";

/** Advances & Loans report — `list` (one row per advance / loan) or `repayments` (history). */
export const exportStaffAdvanceReport = async (
  params: {
    kind: StaffAdvanceReportKind;
    type?: string;
    status?: string;
    search?: string;
    staffId?: string;
    ids?: string[];
  },
  format: SalaryReportFormat = "xlsx",
) => {
  const q = new URLSearchParams();
  q.set("format", format);
  q.set("kind", params.kind);
  if (params.type) q.set("type", params.type);
  if (params.status) q.set("status", params.status);
  if (params.search) q.set("search", params.search);
  if (params.staffId) q.set("staffId", params.staffId);
  if (params.ids?.length) q.set("ids", params.ids.join(","));
  const res = await authedFetch(`/student-management/staff-advances/export-report?${q}`, {
    method: "GET",
  });
  if (!res.ok) throw new Error("Export failed");
  return res.blob();
};

export const exportAcademySalaryReport = async (
  params?: {
    month?: number;
    year?: number;
    status?: string;
    roleName?: string;
    search?: string;
    ids?: string[];
  },
  format: SalaryReportFormat = "xlsx",
) => {
  const q = new URLSearchParams();
  q.set("format", format);
  if (params?.month) q.set("month", String(params.month));
  if (params?.year) q.set("year", String(params.year));
  if (params?.status) q.set("status", params.status);
  if (params?.roleName) q.set("roleName", params.roleName);
  if (params?.search) q.set("search", params.search);
  if (params?.ids?.length) q.set("ids", params.ids.join(","));
  const res = await authedFetch(`/student-management/salaries/export-report?${q}`, {
    method: "GET",
  });
  if (!res.ok) throw new Error("Export failed");
  return res.blob();
};

/** Printable salary slip PDF for one voucher. */
/** `summary` = salary sheet + attendance only; `students` = full slip with student-wise lists. */
export const exportAcademySalarySlip = async (
  id: string,
  variant: "students" | "summary" = "students",
) => {
  const q = variant === "summary" ? "?variant=summary" : "";
  const res = await authedFetch(`/student-management/salaries/${id}/slip${q}`, { method: "GET" });
  if (!res.ok) throw new Error("Could not generate salary slip");
  return res.blob();
};

/** Combined PDF of summary salary slips for all vouchers matching filters (no student lists). */
export const exportAcademySalarySlipsBulk = async (params?: {
  month?: number;
  year?: number;
  status?: string;
  roleName?: string;
  search?: string;
  ids?: string[];
}) => {
  const q = new URLSearchParams();
  if (params?.month) q.set("month", String(params.month));
  if (params?.year) q.set("year", String(params.year));
  if (params?.status) q.set("status", params.status);
  if (params?.roleName) q.set("roleName", params.roleName);
  if (params?.search) q.set("search", params.search);
  if (params?.ids?.length) q.set("ids", params.ids.join(","));
  const qs = q.toString();
  let res: Response;
  try {
    res = await authedFetch(
      `/student-management/salaries/export-slips${qs ? `?${qs}` : ""}`,
      { method: "GET" },
    );
  } catch {
    throw new Error(
      "Cannot reach the server. Make sure the backend is running (port 5000), then try again.",
    );
  }
  if (!res.ok) {
    let message = `Could not generate salary slips (${res.status})`;
    try {
      const ct = res.headers.get("content-type") || "";
      if (ct.includes("json")) {
        const body = (await res.json()) as { message?: string };
        if (body?.message) message = body.message;
      }
    } catch {
      /* keep status message */
    }
    throw new Error(message);
  }
  return res.blob();
};

export const updateAcademySalaryAmount = (id: string, amount: number) =>
  api<AcademySalaryRecord>(`/salaries/${id}/amount`, {
    method: "PATCH",
    body: JSON.stringify({ amount }),
  });

/** Salary before attendance deduction / extra-class pay. */
export const salaryBaseAmount = (r: Pick<AcademySalaryRecord, "amount" | "baseAmount">) =>
  r.baseAmount != null ? Number(r.baseAmount) || 0 : Number(r.amount) || 0;

/** One-line explanation of the attendance adjustment, or "" when there is none. */
export const salaryAttendanceNote = (r: Pick<AcademySalaryRecord, "attendanceAdjustment">) => {
  const a = r.attendanceAdjustment;
  if (!a) return "";
  if (a.basis === "class") {
    const parts = [`${a.missedClasses ?? 0} of ${a.monthClasses ?? 0} classes missed`];
    if (a.extraClasses) parts.push(`${a.extraClasses} extra class${a.extraClasses === 1 ? "" : "es"}`);
    return `${parts.join(" · ")} · Rs ${(a.perClass ?? 0).toLocaleString("en-PK")} per class`;
  }
  return a.fullLeaveDays ? `${a.fullLeaveDays} full leave day${a.fullLeaveDays === 1 ? "" : "s"} · Rs ${(a.perDay ?? 0).toLocaleString("en-PK")} per day` : "";
};

/** Salary actually handed over: amount − advance / loan deduction. */
export const salaryNetAmount = (r: Pick<AcademySalaryRecord, "amount" | "advanceDeductionTotal">) =>
  Math.max(0, (Number(r.amount) || 0) - (Number(r.advanceDeductionTotal) || 0));

/** Override one pending voucher's advance / loan deduction. `null` = automatic again. */
export const setAcademySalaryDeduction = (id: string, amount: number | null) =>
  api<AcademySalaryRecord>(`/salaries/${id}/deduction`, {
    method: "PATCH",
    body: JSON.stringify({ amount }),
  });

// Staff advances & loans — recovered from salary vouchers when they are paid.
export type StaffAdvanceType = "advance" | "loan";
export type StaffAdvanceStatus = "active" | "closed" | "cancelled";

export interface StaffAdvance {
  _id: string;
  staffId:
    | {
        _id: string;
        name: string;
        phone?: string;
        profileImage?: string;
        designation?: string;
        role?: { name: string };
      }
    | string;
  type: StaffAdvanceType;
  amount: number;
  givenDate: string;
  startMonth: number;
  startYear: number;
  installmentAmount: number;
  recoveredAmount: number;
  remainingAmount: number;
  status: StaffAdvanceStatus;
  paymentMethod?: string;
  notes?: string;
  repayments: {
    _id: string;
    salaryRecordId?: string;
    month?: number;
    year?: number;
    amount: number;
    paidAt?: string;
  }[];
  closedAt?: string;
  createdBy?: { _id: string; name: string } | string;
  createdAt?: string;
}

export interface StaffAdvanceSummary {
  totalGiven: number;
  totalRecovered: number;
  totalOutstanding: number;
  activeCount: number;
  closedCount: number;
  advanceOutstanding: number;
  loanOutstanding: number;
}

export const fetchStaffAdvances = async (params?: {
  page?: number;
  limit?: number;
  staffId?: string;
  type?: StaffAdvanceType | "";
  status?: StaffAdvanceStatus | "";
  search?: string;
}) => {
  const q = new URLSearchParams();
  if (params?.page) q.set("page", String(params.page));
  if (params?.limit) q.set("limit", String(params.limit));
  if (params?.staffId) q.set("staffId", params.staffId);
  if (params?.type) q.set("type", params.type);
  if (params?.status) q.set("status", params.status);
  if (params?.search) q.set("search", params.search);
  const res = await authedFetch(`/student-management/staff-advances?${q}`);
  const body = await parseJson<{
    success?: boolean;
    data?: StaffAdvance[];
    pagination?: Pagination;
    message?: string;
  }>(res);
  if (!res.ok) throw new Error(body.message || "Failed to load advances and loans");
  return { records: body.data || [], pagination: body.pagination };
};

export const fetchStaffAdvanceSummary = (params?: { staffId?: string; type?: StaffAdvanceType | "" }) => {
  const q = new URLSearchParams();
  if (params?.staffId) q.set("staffId", params.staffId);
  if (params?.type) q.set("type", params.type);
  const qs = q.toString();
  return api<StaffAdvanceSummary>(`/staff-advances/summary${qs ? `?${qs}` : ""}`);
};

export interface StaffAdvanceDetail extends Omit<StaffAdvance, "repayments"> {
  repayments: {
    _id: string;
    salaryRecordId?: { _id: string; voucherNumber?: string; month: number; year: number } | string | null;
    month?: number;
    year?: number;
    amount: number;
    paidAt?: string;
  }[];
  recordedBy?: { _id: string; name: string } | string;
  updatedAt?: string;
  /** Deductions planned on pending salary vouchers (taken when they are paid). */
  upcomingDeductions: {
    salaryRecordId: string;
    voucherNumber?: string;
    month: number;
    year: number;
    amount: number;
  }[];
}

export const fetchStaffAdvance = (id: string) => api<StaffAdvanceDetail>(`/staff-advances/${id}`);

export const createStaffAdvance = (body: {
  staffId: string;
  type: StaffAdvanceType;
  amount: number;
  installmentAmount?: number;
  givenDate?: string;
  startMonth?: number;
  startYear?: number;
  paymentMethod?: string;
  notes?: string;
}) =>
  api<StaffAdvance>("/staff-advances", { method: "POST", body: JSON.stringify(body) });

export const updateStaffAdvance = (
  id: string,
  body: Partial<{
    amount: number;
    installmentAmount: number;
    givenDate: string;
    startMonth: number;
    startYear: number;
    paymentMethod: string;
    notes: string;
  }>,
) => api<StaffAdvance>(`/staff-advances/${id}`, { method: "PATCH", body: JSON.stringify(body) });

export const repayStaffAdvance = (id: string, body: { amount: number; paidAt?: string; notes?: string }) =>
  api<StaffAdvance>(`/staff-advances/${id}/repay`, { method: "POST", body: JSON.stringify(body) });

export const cancelStaffAdvance = (id: string) =>
  api<StaffAdvance>(`/staff-advances/${id}/cancel`, { method: "POST" });

// Academy expenses — category keys come from Academic Setup → Expense Categories.
export type ExpenseCategory = string;

export interface ExpenseCategoryConfig {
  _id: string;
  key: string;
  name: string;
  description?: string;
  isActive: boolean;
  sortOrder: number;
  usageCount?: number;
  createdAt?: string;
}

/** Fallback labels for the original built-in keys, used until the catalog loads. */
export const EXPENSE_CATEGORY_LABELS: Record<string, string> = {
  rent: "Rent",
  utilities: "Utilities",
  supplies: "Supplies",
  maintenance: "Maintenance",
  marketing: "Marketing",
  transport: "Transport",
  staff_other: "Staff (other)",
  other: "Other",
};

export interface AcademyExpense {
  _id: string;
  title: string;
  category: ExpenseCategory;
  /** Custom label when category is `other`. */
  categoryOther?: string;
  amount: number;
  expenseDate: string;
  vendor?: string;
  description?: string;
  paymentMethod?: string;
  referenceNumber?: string;
  status: "paid" | "planned";
}

/** Display label for an expense category (configured name, or the free-text Other label). */
export function expenseCategoryLabel(
  row: Pick<AcademyExpense, "category" | "categoryOther">,
  categories?: Pick<ExpenseCategoryConfig, "key" | "name">[],
): string {
  if (row.category === "other" && row.categoryOther?.trim()) return row.categoryOther.trim();
  const configured = categories?.find((c) => c.key === row.category)?.name;
  if (configured) return configured;
  return EXPENSE_CATEGORY_LABELS[row.category] || row.category;
}

export const fetchExpenseCategories = () => api<ExpenseCategoryConfig[]>("/expense-categories");

export const createExpenseCategory = (body: {
  name: string;
  description?: string;
  isActive?: boolean;
}) =>
  api<ExpenseCategoryConfig>("/expense-categories", {
    method: "POST",
    body: JSON.stringify(body),
  });

export const seedExpenseCategories = () =>
  api<{ created: number; skipped: number; total: number }>("/expense-categories/seed", {
    method: "POST",
  });

export const updateExpenseCategory = (
  id: string,
  body: { name?: string; description?: string; isActive?: boolean },
) =>
  api<ExpenseCategoryConfig>(`/expense-categories/${id}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });

export const deleteExpenseCategory = (id: string) =>
  api<{ deleted: boolean }>(`/expense-categories/${id}`, { method: "DELETE" });

/** Fee concession / discount types from Academic Setup → Concession Categories. */
export interface ConcessionCategoryConfig {
  _id: string;
  key: string;
  name: string;
  description?: string;
  /** Default concession as a % of the fee (0–100). */
  discountPercent?: number;
  isActive: boolean;
  sortOrder: number;
  usageCount?: number;
  createdAt?: string;
}

export const fetchConcessionCategories = () =>
  api<ConcessionCategoryConfig[]>("/concession-categories");

export const createConcessionCategory = (body: {
  name: string;
  description?: string;
  isActive?: boolean;
}) =>
  api<ConcessionCategoryConfig>("/concession-categories", {
    method: "POST",
    body: JSON.stringify(body),
  });

export const seedConcessionCategories = () =>
  api<{ created: number; skipped: number; total: number }>("/concession-categories/seed", {
    method: "POST",
  });

export const updateConcessionCategory = (
  id: string,
  body: { name?: string; description?: string; isActive?: boolean },
) =>
  api<ConcessionCategoryConfig>(`/concession-categories/${id}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });

export const deleteConcessionCategory = (id: string) =>
  api<{ deleted: boolean }>(`/concession-categories/${id}`, { method: "DELETE" });

export interface AcademyExpenseSummary {
  recordsCount: number;
  totalAmount: number;
  paidAmount: number;
  plannedAmount: number;
  byCategory: Record<string, number>;
}

export const fetchAcademyExpenses = async (params?: {
  page?: number;
  limit?: number;
  category?: string;
  status?: string;
  month?: number;
  year?: number;
  from?: string;
  to?: string;
  search?: string;
}) => {
  const q = new URLSearchParams();
  if (params?.page) q.set("page", String(params.page));
  if (params?.limit) q.set("limit", String(params.limit));
  if (params?.category) q.set("category", params.category);
  if (params?.status) q.set("status", params.status);
  if (params?.month) q.set("month", String(params.month));
  if (params?.year) q.set("year", String(params.year));
  if (params?.from) q.set("from", params.from);
  if (params?.to) q.set("to", params.to);
  if (params?.search) q.set("search", params.search);
  const res = await authedFetch(`/student-management/expenses?${q}`);
  const body = await parseJson<{
    success?: boolean;
    data?: AcademyExpense[];
    pagination?: Pagination;
    message?: string;
  }>(res);
  if (!res.ok) throw new Error(body.message || "Failed to load expenses");
  return { records: body.data || [], pagination: body.pagination };
};

export const fetchAcademyExpenseSummary = (params?: {
  month?: number;
  year?: number;
  from?: string;
  to?: string;
  category?: string;
}) => {
  const q = new URLSearchParams();
  if (params?.month) q.set("month", String(params.month));
  if (params?.year) q.set("year", String(params.year));
  if (params?.from) q.set("from", params.from);
  if (params?.to) q.set("to", params.to);
  if (params?.category) q.set("category", params.category);
  const qs = q.toString();
  return api<AcademyExpenseSummary>(`/expenses/summary${qs ? `?${qs}` : ""}`);
};

export const createAcademyExpense = (body: {
  title: string;
  category: ExpenseCategory;
  categoryOther?: string;
  amount: number;
  expenseDate: string;
  vendor?: string;
  description?: string;
  paymentMethod?: string;
  referenceNumber?: string;
  status?: "paid" | "planned";
}) =>
  api<AcademyExpense>("/expenses", { method: "POST", body: JSON.stringify(body) });

export const updateAcademyExpense = (id: string, body: Partial<AcademyExpense>) =>
  api<AcademyExpense>(`/expenses/${id}`, { method: "PATCH", body: JSON.stringify(body) });

export const deleteAcademyExpense = (id: string) =>
  api<{ deleted: boolean }>(`/expenses/${id}`, { method: "DELETE" });

export type ExpenseReportFormat = "xlsx" | "pdf";
/** list = line-by-line expense report; summary = date × category sheet. */
export type ExpenseReportKind = "list" | "summary";

export const exportAcademyExpenseReport = async (
  params?: {
    month?: number;
    year?: number;
    from?: string;
    to?: string;
    category?: string;
    status?: string;
    search?: string;
  },
  format: ExpenseReportFormat = "xlsx",
  reportKind: ExpenseReportKind = "list",
) => {
  const q = new URLSearchParams();
  q.set("format", format);
  if (reportKind === "summary") q.set("reportKind", "summary");
  if (params?.month) q.set("month", String(params.month));
  if (params?.year) q.set("year", String(params.year));
  if (params?.from) q.set("from", params.from);
  if (params?.to) q.set("to", params.to);
  if (params?.category) q.set("category", params.category);
  if (params?.status) q.set("status", params.status);
  if (params?.search) q.set("search", params.search);
  const res = await authedFetch(`/student-management/expenses/export-report?${q}`, {
    method: "GET",
  });
  if (!res.ok) throw new Error("Export failed");
  return res.blob();
};

// Academy attendance
export interface AcademyAttendanceDay {
  date: string;
  students: AcademyStudent[];
  records: AcademyAttendanceRecord[];
  holiday?: boolean;
  holidayName?: string;
  holidayStudentIds?: string[];
  /** Every student's session has this weekday off (Configuration → Session → Working days). */
  offDay?: boolean;
  /** Students whose session has this weekday off — they can't be marked and aren't absent. */
  offDayStudentIds?: string[];
  /** e.g. "Saturday" */
  offDayName?: string;
  /** e.g. "Mon–Fri" */
  workingDaysText?: string;
  /** "HH:MM" — end-of-day auto-absent cut-off (school time). */
  autoAbsentTime?: string;
  summary: {
    present: number;
    absent: number;
    leave: number;
    late: number;
    /** Always 0 — unmarked students count as absent. */
    unmarked?: number;
  };
}

export interface AcademyAttendanceMonthSummary {
  total: number;
  present: number;
  absent: number;
  late: number;
  leave: number;
}

export const fetchAcademyAttendanceDay = (params: {
  date: string;
  classId?: string;
  sectionId?: string;
  sessionId?: string;
  studentId?: string;
}) => {
  const q = new URLSearchParams({ date: params.date });
  if (params.classId) q.set("classId", params.classId);
  if (params.sectionId) q.set("sectionId", params.sectionId);
  if (params.sessionId) q.set("sessionId", params.sessionId);
  if (params.studentId) q.set("studentId", params.studentId);
  return api<AcademyAttendanceDay>(`/attendance?${q}`);
};

export type AcademyAttendanceGroupSummary = {
  classId: string;
  sectionId: string | null;
  total: number;
  marked: number;
  summary: AcademyAttendanceDay["summary"];
  offDay?: boolean;
  holiday?: boolean;
};

/** Day totals for many class/sections in one request (instead of one request per class). */
export const fetchAcademyAttendanceDaySummary = (params: {
  date: string;
  sessionId?: string;
  groups: { classId: string; sectionId?: string }[];
}) => {
  const q = new URLSearchParams({
    date: params.date,
    groups: params.groups.map((g) => `${g.classId}:${g.sectionId || ""}`).join(","),
  });
  if (params.sessionId) q.set("sessionId", params.sessionId);
  return api<AcademyAttendanceGroupSummary[]>(`/attendance/day-summary?${q}`);
};

/** Admin only: publish a class test's results so parents can see the marks. */
export const publishClassTestResults = (testId: string) =>
  api<{ _id: string; resultsPublished: boolean; resultsPublishedAt: string; alreadyPublished: boolean }>(
    `/class-tests/${testId}/publish-results`,
    { method: "POST", body: "{}" },
  );

/** Admin: unapprove a class test — parents stop seeing its marks. */
export const unpublishClassTestResults = (testId: string) =>
  api<{ _id: string; resultsPublished: boolean }>(`/class-tests/${testId}/unpublish-results`, {
    method: "POST",
    body: "{}",
  });

export const markAcademyAttendance = (body: {
  date: string;
  entries: { studentId: string; status: "present" | "absent" | "late" | "leave" }[];
}) =>
  api<AcademyAttendanceRecord[]>("/attendance/mark", {
    method: "POST",
    body: JSON.stringify(body),
  });

export const confirmAcademyAbsentNotify = (body: {
  date: string;
  classId?: string;
  sectionId?: string;
  sessionId?: string;
}) =>
  api<{
    date: string;
    pending: number;
    notified: number;
    parentAlerts: number;
  }>("/attendance/confirm-absent-notify", {
    method: "POST",
    body: JSON.stringify(body),
  });

export const fetchAcademyAttendanceSummary = (params: {
  month: number;
  year: number;
  studentId?: string;
}) => {
  const q = new URLSearchParams({
    month: String(params.month),
    year: String(params.year),
  });
  if (params.studentId) q.set("studentId", params.studentId);
  return api<AcademyAttendanceMonthSummary>(`/attendance/summary?${q}`);
};

export interface StudentMonthAttendance {
  month: number;
  year: number;
  daysInMonth: number;
  summary: AcademyAttendanceMonthSummary & { attendanceRate: number | null };
  records: AcademyAttendanceRecord[];
}

export const fetchStudentMonthAttendance = (params: {
  studentId: string;
  month: number;
  year: number;
}) => {
  const q = new URLSearchParams({
    month: String(params.month),
    year: String(params.year),
  });
  return api<StudentMonthAttendance>(`/attendance/student/${params.studentId}?${q}`);
};

export type AttendanceExportFormat = "xlsx" | "pdf";

export type AttendanceExportReportKind = "attendance" | "absent";

export interface AcademyAbsentDayGroup {
  date: string;
  count: number;
  students: AcademyStudent[];
}

export interface AcademyAbsentList {
  dateFrom: string;
  dateTo: string;
  days: AcademyAbsentDayGroup[];
  totalAbsent: number;
  summary: { absent: number; days: number };
}

export const fetchAcademyAbsentList = (params: {
  date?: string;
  dateFrom?: string;
  dateTo?: string;
  classId?: string;
  sectionId?: string;
  sessionId?: string;
  studentId?: string;
}) => {
  const dateFrom = params.dateFrom || params.date;
  const dateTo = params.dateTo || params.dateFrom || params.date;
  if (!dateFrom || !dateTo) throw new Error("dateFrom and dateTo are required");
  const q = new URLSearchParams({ dateFrom, dateTo });
  if (dateFrom === dateTo) q.set("date", dateFrom);
  if (params.classId) q.set("classId", params.classId);
  if (params.sectionId) q.set("sectionId", params.sectionId);
  if (params.sessionId) q.set("sessionId", params.sessionId);
  if (params.studentId) q.set("studentId", params.studentId);
  return api<AcademyAbsentList>(`/attendance/absent?${q}`);
};

export const exportAcademyAttendance = async (
  params: {
    /** Single day (legacy). Prefer dateFrom + dateTo for custom ranges. */
    date?: string;
    dateFrom?: string;
    dateTo?: string;
    classId?: string;
    sectionId?: string;
    sessionId?: string;
    studentId?: string;
    reportKind?: AttendanceExportReportKind;
  },
  format: AttendanceExportFormat = "xlsx",
) => {
  const dateFrom = params.dateFrom || params.date;
  const dateTo = params.dateTo || params.dateFrom || params.date;
  if (!dateFrom || !dateTo) throw new Error("dateFrom and dateTo are required");
  const q = new URLSearchParams({ dateFrom, dateTo, format });
  // Keep `date` for older backends when range is a single day
  if (dateFrom === dateTo) q.set("date", dateFrom);
  if (params.reportKind) q.set("reportKind", params.reportKind);
  if (params.classId) q.set("classId", params.classId);
  if (params.sectionId) q.set("sectionId", params.sectionId);
  if (params.sessionId) q.set("sessionId", params.sessionId);
  if (params.studentId) q.set("studentId", params.studentId);
  const res = await authedFetch(`/student-management/attendance/export?${q}`, { method: "GET" });
  if (!res.ok) throw new Error("Export failed");
  return res.blob();
};

// Assessments (umbrella: Tests + Exams — see assessmentTaxonomy.ts)
export type {
  AssessmentType,
  AssessmentCategory,
  CanonicalAssessmentType,
} from "./assessmentTaxonomy";
export {
  ASSESSMENT_CATEGORIES,
  ASSESSMENT_TYPES,
  ASSESSMENT_TYPE_KEYS,
  ASSESSMENT_TYPE_LABELS,
  TEST_TYPE_KEYS,
  EXAM_TYPE_KEYS,
  EXAM_TYPE_LABELS,
  assessmentTypeLabel,
  assessmentCategoryOf,
  isTestType,
  isExamType,
  typesForCategory,
} from "./assessmentTaxonomy";

export const fetchStudentAssessments = (studentId: string) =>
  api<AcademyAssessmentRecord[]>(`/students/${studentId}/assessments`);

export const createAssessment = (
  studentId: string,
  body: {
    subjectId?: string;
    title: string;
    assessmentType: AssessmentType;
    examDate: string;
    totalMarks: number;
    obtainedMarks: number;
    remarks?: string;
  }
) =>
  api<AcademyAssessmentRecord>(`/students/${studentId}/assessments`, {
    method: "POST",
    body: JSON.stringify(body),
  });

export const updateAssessment = (
  id: string,
  body: Partial<{
    subjectId: string;
    title: string;
    assessmentType: AssessmentType;
    examDate: string;
    totalMarks: number;
    obtainedMarks: number;
    remarks: string;
  }>
) =>
  api<AcademyAssessmentRecord>(`/assessments/${id}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });

export const deleteAssessment = (id: string) =>
  api<{ ok: boolean }>(`/assessments/${id}`, { method: "DELETE" });

export interface ClassTestEntryRow {
  student: {
    _id: string;
    studentId?: string;
    studentName: string;
    fatherName?: string;
    rollNumber?: string;
    phone?: string;
    contactPhoneRes?: string;
    guardianName?: string;
    sectionName?: string;
    disciplineName?: string;
  };
  assessment: AcademyAssessmentRecord | null;
}

export type ClassTestRecurrence = "once" | "daily" | "weekly" | "monthly";

export interface AcademyClassTest {
  _id: string;
  /** false = marks hidden from parents until an admin publishes them; missing = visible (older tests). */
  resultsPublished?: boolean;
  resultsPublishedAt?: string;
  /** Marks-entry progress (list endpoint only). */
  marksProgress?: { expected: number; entered: number; absent: number; left: number } | null;
  classId: string | AcademyClass;
  sectionId?: string | AcademySection;
  disciplineId?: string | AcademyDiscipline;
  subjectId: string | AcademySubject;
  title: string;
  seriesLabel?: string;
  assessmentType: AssessmentType;
  examDate: string;
  testTime?: string;
  totalMarks: number;
  syllabus?: string;
  status: "open" | "closed";
  recurrence?: ClassTestRecurrence;
  seriesId?: string;
  occurrenceIndex?: number;
  occurrenceCount?: number;
  planId?: string;
  planItemId?: string;
  assignmentId?: string;
  teacherId?: CreatedByUser | string;
  createdAt?: string;
  createdBy?: CreatedByUser | string;
}

export interface CreateClassTestResponse {
  test: AcademyClassTest;
  tests: AcademyClassTest[];
  seriesId?: string;
  createdCount: number;
}

export interface ClassTestSeriesSibling {
  _id: string;
  title: string;
  examDate: string;
  testTime?: string;
  occurrenceIndex?: number;
  occurrenceCount?: number;
  status: "open" | "closed";
}

export interface ClassTestMarksEntry {
  test: AcademyClassTest;
  series?: ClassTestSeriesSibling[];
  students: ClassTestEntryRow[];
}

export function fetchClassTests(classId?: string, seriesId?: string, sessionId?: string) {
  const params = new URLSearchParams();
  if (classId) params.set("classId", classId);
  if (seriesId) params.set("seriesId", seriesId);
  if (sessionId) params.set("sessionId", sessionId);
  const q = params.toString() ? `?${params.toString()}` : "";
  return api<AcademyClassTest[]>(`/class-tests${q}`);
}

export function createClassTest(body: {
  classId: string;
  subjectId: string;
  title: string;
  assessmentType: AssessmentType;
  examDate: string;
  testTime?: string;
  totalMarks: number;
  recurrence?: ClassTestRecurrence;
  seriesCount?: number;
}) {
  return api<CreateClassTestResponse>("/class-tests", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

/** Format date + optional clock time for list/detail. */
export function formatClassTestSchedule(test: Pick<AcademyClassTest, "examDate" | "testTime">) {
  const d = new Date(test.examDate);
  const date = d.toLocaleDateString();
  const time = formatWallClock(test.testTime);
  return time ? `${date} at ${time}` : date;
}

export function fetchClassTestEntry(testId: string) {
  return api<ClassTestMarksEntry>(`/class-tests/${testId}/entry`);
}

export async function fetchAwardListPdf(testId: string) {
  const res = await authedFetch(`/student-management/class-tests/${testId}/award-list.pdf`);
  if (!res.ok) {
    const body = await parseJson<{ message?: string }>(res);
    throw new Error(body.message || "Failed to load award list");
  }
  return res.blob();
}

/** Opens award list PDF in a new tab for preview (user can print from the browser). */
export async function previewAwardListPdf(testId: string) {
  const preview = window.open("about:blank", "_blank");
  try {
    const blob = await fetchAwardListPdf(testId);
    const url = URL.createObjectURL(blob);
    if (preview && !preview.closed) {
      preview.location.replace(url);
      preview.focus();
    } else {
      const a = document.createElement("a");
      a.href = url;
      a.download = `award-list-${testId}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    }
    window.setTimeout(() => URL.revokeObjectURL(url), 120_000);
  } catch (err) {
    preview?.close();
    throw err;
  }
}

export type ClassTestMarksReportView = "test" | "subject" | "student";

export async function fetchClassTestMarksReportPdf(
  testId: string,
  opts?: {
    view?: ClassTestMarksReportView;
    studentId?: string;
    studentIds?: string[];
  }
) {
  const params = new URLSearchParams();
  params.set("view", opts?.view || "test");
  if (opts?.studentId) params.set("studentId", opts.studentId);
  if (opts?.studentIds?.length) params.set("studentIds", opts.studentIds.join(","));
  const res = await authedFetch(
    `/student-management/class-tests/${testId}/marks-report.pdf?${params.toString()}`
  );
  if (!res.ok) {
    const body = await parseJson<{ message?: string }>(res);
    throw new Error(body.message || "Failed to load marks report");
  }
  return res.blob();
}

/** Toppers list PDF (class + section-wise) for a class-test round. */
export async function fetchClassTestToppersPdf(
  testId: string,
  format: "pdf" | "excel" = "pdf",
  positions: string = "3",
  sectionId?: string,
) {
  const q = new URLSearchParams({ positions });
  if (format === "excel") q.set("format", "excel");
  if (sectionId) q.set("sectionId", sectionId);
  const res = await authedFetch(`/student-management/class-tests/${testId}/toppers.pdf?${q.toString()}`);
  if (!res.ok) {
    const body = await parseJson<{ message?: string }>(res);
    throw new Error(body.message || "Could not make the toppers list");
  }
  return res.blob();
}

export type StudentSubjectReportItem = {
  kind: "test" | "exam";
  title: string;
  date: string | null;
  obtained: number;
  total: number;
  absent: boolean;
  pct: number | null;
  published: boolean;
};
export type StudentSubjectReport = {
  student: { _id: string; studentName: string; fatherName: string; rollNumber: string; className: string; sectionName: string };
  subjects: {
    subjectId: string;
    subjectName: string;
    subjectCode: string;
    items: StudentSubjectReportItem[];
    tests: number;
    exams: number;
    obtained: number;
    total: number;
    pct: number | null;
    grade: string;
  }[];
};

/** One student's tests and exams grouped by subject. */
export const fetchStudentSubjectReport = (studentId: string) =>
  api<StudentSubjectReport>(`/students/${studentId}/subject-report`);

/** PDF: a whole class/section's marks in one subject (every test and exam). */
export async function fetchClassSubjectReportPdf(params: { classId: string; sectionId?: string; subjectId: string }) {
  const q = new URLSearchParams({ classId: params.classId, subjectId: params.subjectId });
  if (params.sectionId) q.set("sectionId", params.sectionId);
  const res = await authedFetch(`/student-management/class-subject-report.pdf?${q.toString()}`);
  if (!res.ok) {
    const body = await parseJson<{ message?: string }>(res);
    throw new Error(body.message || "Failed to load the class report");
  }
  return res.blob();
}

/** PDF of one subject's tests and exams for one student. */
export async function fetchStudentSubjectReportPdf(studentId: string, subjectId: string) {
  const res = await authedFetch(
    `/student-management/students/${studentId}/subject-report.pdf?subjectId=${encodeURIComponent(subjectId)}`
  );
  if (!res.ok) {
    const body = await parseJson<{ message?: string }>(res);
    throw new Error(body.message || "Failed to load the report");
  }
  return res.blob();
}

/** Opens filled class-test marks report PDF (test / subject / student wise). */
export async function previewClassTestMarksReportPdf(
  testId: string,
  opts?: {
    view?: ClassTestMarksReportView;
    studentId?: string;
    studentIds?: string[];
  }
) {
  const preview = window.open("about:blank", "_blank");
  try {
    const blob = await fetchClassTestMarksReportPdf(testId, opts);
    const url = URL.createObjectURL(blob);
    const view = opts?.view || "test";
    if (preview && !preview.closed) {
      preview.location.replace(url);
      preview.focus();
    } else {
      const a = document.createElement("a");
      a.href = url;
      a.download = `marks-report-${view}-${testId}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    }
    window.setTimeout(() => URL.revokeObjectURL(url), 120_000);
  } catch (err) {
    preview?.close();
    throw err;
  }
}

/** Opens class-test marks report and triggers the browser print dialog. */
export async function printClassTestMarksReportPdf(
  testId: string,
  opts?: {
    view?: ClassTestMarksReportView;
    studentId?: string;
    studentIds?: string[];
  }
) {
  return openPdfForPrint(
    () => fetchClassTestMarksReportPdf(testId, opts),
    `marks-report-${opts?.view || "test"}-${testId}.pdf`
  );
}

export function saveClassTestMarks(
  testId: string,
  entries: {
    studentId: string;
    assessmentId?: string;
    obtainedMarks: number | string;
    isAbsent?: boolean;
    remarks?: string;
    testPaperImage?: string;
  }[]
) {
  return api<{ savedCount: number }>(`/class-tests/${testId}/marks`, {
    method: "POST",
    body: JSON.stringify({ entries }),
  });
}

export async function uploadClassTestPaper(
  testId: string,
  studentId: string,
  file: File
): Promise<{ testPaperImage: string }> {
  const fd = new FormData();
  fd.append("testPaper", file);
  const res = await authedFetch(
    `/student-management/class-tests/${testId}/students/${studentId}/test-paper`,
    {
      method: "POST",
      body: fd,
    }
  );
  const body = await parseJson<{ success?: boolean; data?: { testPaperImage: string }; message?: string }>(res);
  if (!res.ok) throw new Error(body.message || "Upload failed");
  if (!body.data?.testPaperImage) throw new Error("Invalid upload response");
  return body.data;
}

export function deleteClassTest(testId: string, options?: { deleteSeries?: boolean }) {
  const q = options?.deleteSeries ? "?series=true" : "";
  return api<{ ok: boolean; deletedCount?: number }>(`/class-tests/${testId}${q}`, { method: "DELETE" });
}
