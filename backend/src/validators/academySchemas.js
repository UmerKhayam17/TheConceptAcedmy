const Joi = require('joi');

const objectId = Joi.string().hex().length(24);

/** Tuition relief chosen at registration / in Student Fee modal (concession OR exemption). */
const feeReliefFields = {
  feeReliefType: Joi.string().valid('', 'concession', 'exemption'),
  concessionCategory: Joi.string().trim().allow(''),
  concessionPercent: Joi.number().min(0).max(100),
  exemptionRemarks: Joi.string().trim().allow('').max(200),
};

const academyClassBody = Joi.object({
  sessionId: objectId.required(),
  className: Joi.string().trim().required(),
  totalSubjects: Joi.number().integer().min(0).optional(),
  status: Joi.string().valid('active', 'inactive').optional(),
});

const academyClassPatch = Joi.object({
  sessionId: objectId,
  className: Joi.string().trim().min(1),
  totalSubjects: Joi.number().integer().min(0),
  status: Joi.string().valid('active', 'inactive'),
}).min(1);

const academySubjectBody = Joi.object({
  subjectName: Joi.string().trim().required(),
  classId: objectId.required(),
  subjectCode: Joi.string().trim().required(),
  status: Joi.string().valid('active', 'inactive').optional(),
  enrollmentType: Joi.string().valid('required', 'choice').default('required'),
  choiceGroupName: Joi.string().trim().optional().allow(''),
  pickCount: Joi.number().integer().min(1).default(1),
  tuitionSharePercent: Joi.number().min(0).max(100).optional(),
});

const academySubjectPatch = Joi.object({
  subjectName: Joi.string().trim(),
  subjectCode: Joi.string().trim(),
  status: Joi.string().valid('active', 'inactive'),
  enrollmentType: Joi.string().valid('required', 'choice'),
  choiceGroupName: Joi.string().trim().allow(''),
  pickCount: Joi.number().integer().min(1),
  tuitionSharePercent: Joi.number().min(0).max(100),
}).min(1);

const academySubjectBulkChoiceBody = Joi.object({
  groupName: Joi.string().trim().required(),
  pickCount: Joi.number().integer().min(1).default(1),
  subjects: Joi.array()
    .items(
      Joi.object({
        subjectName: Joi.string().trim().required(),
        subjectCode: Joi.string().trim().required(),
      })
    )
    .min(2)
    .max(10)
    .required(),
});

const academySectionBody = Joi.object({
  sectionName: Joi.string().trim().required(),
  classId: objectId.required(),
  useClassSubjects: Joi.boolean().default(true),
  subjectIds: Joi.array().items(objectId).default([]),
  status: Joi.string().valid('active', 'inactive').optional(),
});

const academySectionPatch = Joi.object({
  sectionName: Joi.string().trim(),
  useClassSubjects: Joi.boolean(),
  subjectIds: Joi.array().items(objectId),
  status: Joi.string().valid('active', 'inactive'),
}).min(1);

const academyDisciplineBody = Joi.object({
  name: Joi.string().trim().required(),
  code: Joi.string().trim().allow('').optional(),
  classId: objectId.required(),
  subjectIds: Joi.array().items(objectId).default([]),
  status: Joi.string().valid('active', 'inactive').optional(),
});

const academyDisciplinePatch = Joi.object({
  name: Joi.string().trim(),
  code: Joi.string().trim(),
  subjectIds: Joi.array().items(objectId),
  status: Joi.string().valid('active', 'inactive'),
}).min(1);

const academyFeeStructureBody = Joi.object({
  classId: objectId.required(),
  perSubjectFee: Joi.number().min(0).required(),
  fullPackageFee: Joi.number().min(0).required(),
  admissionFee: Joi.number().min(0).required(),
  status: Joi.string().valid('active', 'inactive').optional(),
  effectiveDate: Joi.date().optional(),
});

const academyFeeStructurePatch = Joi.object({
  perSubjectFee: Joi.number().min(0),
  fullPackageFee: Joi.number().min(0),
  admissionFee: Joi.number().min(0),
  status: Joi.string().valid('active', 'inactive'),
  effectiveDate: Joi.date(),
}).min(1);

const academyAdditionalChargeBody = Joi.object({
  name: Joi.string().trim().required(),
  amount: Joi.number().min(0).required(),
  frequency: Joi.string().valid('every_month', 'selected_months').required(),
  months: Joi.array().items(Joi.number().integer().min(1).max(12)).default([]),
  applicability: Joi.string().valid('all', 'class', 'students').required(),
  classIds: Joi.array().items(objectId).default([]),
  sectionIds: Joi.array().items(objectId).default([]),
  studentIds: Joi.array().items(objectId).default([]),
  status: Joi.string().valid('active', 'inactive').default('active'),
});

const academyAdditionalChargePatch = Joi.object({
  name: Joi.string().trim(),
  amount: Joi.number().min(0),
  frequency: Joi.string().valid('every_month', 'selected_months'),
  months: Joi.array().items(Joi.number().integer().min(1).max(12)),
  applicability: Joi.string().valid('all', 'class', 'students'),
  classIds: Joi.array().items(objectId),
  sectionIds: Joi.array().items(objectId),
  studentIds: Joi.array().items(objectId),
  status: Joi.string().valid('active', 'inactive'),
}).min(1);

const academicRecord = Joi.object({
  institutionName: Joi.string().allow('').trim(),
  className: Joi.string().allow('').trim(),
  totalMarks: Joi.number().min(0).allow(null, ''),
  obtainedMarks: Joi.number().min(0).allow(null, ''),
  percentage: Joi.number().min(0).max(100).allow(null, ''),
  year: Joi.string().allow('').trim(),
});

const studentProfileFields = {
  dateOfBirth: Joi.date().required(),
  nationality: Joi.string().trim().default('Pakistan'),
  guardianName: Joi.string().allow('').trim(),
  guardianRelation: Joi.string().allow('').trim(),
  fatherGuardianCnic: Joi.string().allow('').trim(),
  guardianOccupation: Joi.string().allow('').trim(),
  guardianWorkAddress: Joi.string().allow('').trim(),
  guardianEmail: Joi.string().trim().allow('').empty('').email({ tlds: { allow: false } }),
  studentEmail: Joi.string().trim().allow('').empty('').email({ tlds: { allow: false } }),
  postalAddress: Joi.string().allow('').trim(),
  contactPhoneRes: Joi.string().allow('').trim(),
  mobileNo: Joi.string().trim(),
  permanentAddress: Joi.string().allow('').trim(),
  currentSchoolCollege: Joi.string().allow('').trim(),
  academicHistory: Joi.array().items(academicRecord).default([]),
  address: Joi.string().allow('').trim(),
};

const academyStudentRegister = Joi.object({
  studentName: Joi.string().trim().required(),
  fatherName: Joi.string().trim().required(),
  phone: Joi.string().trim(),
  gender: Joi.string().valid('male', 'female', 'other').required(),
  classId: objectId.required(),
  sectionId: objectId.required(),
  disciplineId: objectId.allow(null, ''),
  selectedSubjects: Joi.array().items(objectId).default([]),
  isFullPackage: Joi.boolean().default(false),
  discountAmount: Joi.number().min(0).default(0),
  monthlyFeeDiscount: Joi.number().min(0).default(0),
  admissionFeeDiscount: Joi.number().min(0).default(0),
  ...feeReliefFields,
  defaultChargeIds: Joi.array().items(objectId).default([]),
  status: Joi.string().valid('pending_fee', 'active', 'inactive', 'suspended').optional(),
  ...studentProfileFields,
  guardianEmail: Joi.string().trim().email({ tlds: { allow: false } }).required(),
  parentPassword: Joi.string().min(8).required(),
}).or('phone', 'mobileNo');

const academyStudentProvisional = Joi.object({
  studentName: Joi.string().trim().required(),
  fatherName: Joi.string().trim().required(),
  phone: Joi.string().trim().required(),
  dateOfBirth: Joi.date().required(),
  gender: Joi.string().valid('male', 'female', 'other').required(),
  classId: objectId.required(),
  description: Joi.string().allow('').trim().max(2000),
});

const academyStudentActivate = Joi.object({
  studentName: Joi.string().trim(),
  fatherName: Joi.string().trim(),
  phone: Joi.string().trim(),
  gender: Joi.string().valid('male', 'female', 'other').required(),
  classId: objectId,
  sectionId: objectId.required(),
  disciplineId: objectId.allow(null, ''),
  selectedSubjects: Joi.array().items(objectId).default([]),
  isFullPackage: Joi.boolean().default(false),
  discountAmount: Joi.number().min(0).default(0),
  monthlyFeeDiscount: Joi.number().min(0).default(0),
  admissionFeeDiscount: Joi.number().min(0).default(0),
  ...feeReliefFields,
  defaultChargeIds: Joi.array().items(objectId).default([]),
  guardianEmail: Joi.string().trim().allow('').empty('').email({ tlds: { allow: false } }),
  parentPassword: Joi.string().min(8).optional(),
  studentPassword: Joi.string().min(8).optional(),
  paymentMethod: Joi.string().valid('cash', 'bank_transfer', 'online', 'other').default('cash'),
  receiptNumber: Joi.string().trim().allow('').optional(),
  paymentDate: Joi.date().optional(),
  dateOfBirth: Joi.date(),
  nationality: Joi.string().trim(),
  guardianName: Joi.string().allow('').trim(),
  guardianRelation: Joi.string().allow('').trim(),
  fatherGuardianCnic: Joi.string().allow('').trim(),
  guardianOccupation: Joi.string().allow('').trim(),
  guardianWorkAddress: Joi.string().allow('').trim(),
  studentEmail: Joi.string().trim().allow('').empty('').email({ tlds: { allow: false } }),
  postalAddress: Joi.string().allow('').trim(),
  contactPhoneRes: Joi.string().allow('').trim(),
  mobileNo: Joi.string().trim(),
  permanentAddress: Joi.string().allow('').trim(),
  currentSchoolCollege: Joi.string().allow('').trim(),
  academicHistory: Joi.array().items(academicRecord).default([]),
  address: Joi.string().allow('').trim(),
}).or('phone', 'mobileNo');

/** Subjects + discounts → unpaid enrollment voucher (no section yet). */
const academyEnrollmentVoucher = Joi.object({
  studentName: Joi.string().trim(),
  fatherName: Joi.string().trim(),
  phone: Joi.string().trim(),
  mobileNo: Joi.string().trim(),
  gender: Joi.string().valid('male', 'female', 'other'),
  classId: objectId,
  disciplineId: objectId.allow(null, ''),
  selectedSubjects: Joi.array().items(objectId).default([]),
  isFullPackage: Joi.boolean().default(false),
  discountAmount: Joi.number().min(0).default(0),
  monthlyFeeDiscount: Joi.number().min(0).default(0),
  admissionFeeDiscount: Joi.number().min(0).default(0),
  ...feeReliefFields,
  defaultChargeIds: Joi.array().items(objectId).default([]),
  paymentDate: Joi.date().optional(),
  guardianName: Joi.string().allow('').trim(),
  dateOfBirth: Joi.date(),
  nationality: Joi.string().trim(),
  guardianRelation: Joi.string().allow('').trim(),
  fatherGuardianCnic: Joi.string().allow('').trim(),
  guardianOccupation: Joi.string().allow('').trim(),
  guardianWorkAddress: Joi.string().allow('').trim(),
  studentEmail: Joi.string().trim().allow('').empty('').email({ tlds: { allow: false } }),
  postalAddress: Joi.string().allow('').trim(),
  contactPhoneRes: Joi.string().allow('').trim(),
  permanentAddress: Joi.string().allow('').trim(),
  currentSchoolCollege: Joi.string().allow('').trim(),
  academicHistory: Joi.array().items(academicRecord).default([]),
  address: Joi.string().allow('').trim(),
});

/** After paid enrollment voucher — assign section and activate. */
const academyAssignSection = Joi.object({
  sectionId: objectId.required(),
  classId: objectId,
  studentName: Joi.string().trim(),
  fatherName: Joi.string().trim(),
  phone: Joi.string().trim(),
  mobileNo: Joi.string().trim(),
  gender: Joi.string().valid('male', 'female', 'other'),
  guardianName: Joi.string().allow('').trim(),
  dateOfBirth: Joi.date(),
  nationality: Joi.string().trim(),
  guardianRelation: Joi.string().allow('').trim(),
  fatherGuardianCnic: Joi.string().allow('').trim(),
  guardianOccupation: Joi.string().allow('').trim(),
  guardianWorkAddress: Joi.string().allow('').trim(),
  studentEmail: Joi.string().trim().allow('').empty('').email({ tlds: { allow: false } }),
  postalAddress: Joi.string().allow('').trim(),
  contactPhoneRes: Joi.string().allow('').trim(),
  permanentAddress: Joi.string().allow('').trim(),
  currentSchoolCollege: Joi.string().allow('').trim(),
  academicHistory: Joi.array().items(academicRecord).default([]),
  address: Joi.string().allow('').trim(),
});

/** Move an active student to another section in the same class. */
const academyChangeSection = Joi.object({
  sectionId: objectId.required(),
  selectedSubjects: Joi.array().items(objectId),
  isFullPackage: Joi.boolean(),
  notes: Joi.string().allow('').trim().max(500),
});

const academyStudentDirectRegister = Joi.object({
  studentName: Joi.string().trim().required(),
  fatherName: Joi.string().trim().required(),
  dateOfBirth: Joi.date().required(),
  phone: Joi.string().trim(),
  gender: Joi.string().valid('male', 'female', 'other').required(),
  classId: objectId.required(),
  sectionId: objectId.required(),
  disciplineId: objectId.allow(null, ''),
  selectedSubjects: Joi.array().items(objectId).default([]),
  isFullPackage: Joi.boolean().default(false),
  discountAmount: Joi.number().min(0).default(0),
  monthlyFeeDiscount: Joi.number().min(0).default(0),
  admissionFeeDiscount: Joi.number().min(0).default(0),
  ...feeReliefFields,
  defaultChargeIds: Joi.array().items(objectId).default([]),
  guardianEmail: Joi.string().trim().allow('').empty('').email({ tlds: { allow: false } }),
  studentPassword: Joi.string().min(8).optional(),
  paymentMethod: Joi.string().valid('cash', 'bank_transfer', 'online', 'other').default('cash'),
  receiptNumber: Joi.string().trim().allow('').optional(),
  paymentDate: Joi.date().optional(),
  nationality: Joi.string().trim(),
  guardianName: Joi.string().allow('').trim(),
  guardianRelation: Joi.string().allow('').trim(),
  fatherGuardianCnic: Joi.string().allow('').trim(),
  guardianOccupation: Joi.string().allow('').trim(),
  guardianWorkAddress: Joi.string().allow('').trim(),
  studentEmail: Joi.string().trim().allow('').empty('').email({ tlds: { allow: false } }),
  postalAddress: Joi.string().allow('').trim(),
  contactPhoneRes: Joi.string().allow('').trim(),
  mobileNo: Joi.string().trim(),
  permanentAddress: Joi.string().allow('').trim(),
  currentSchoolCollege: Joi.string().allow('').trim(),
  academicHistory: Joi.array().items(academicRecord).default([]),
  address: Joi.string().allow('').trim(),
}).or('phone', 'mobileNo');

const academyStudentPatch = Joi.object({
  studentName: Joi.string().trim(),
  fatherName: Joi.string().trim(),
  phone: Joi.string().trim(),
  gender: Joi.string().valid('male', 'female', 'other'),
  classId: objectId,
  sectionId: objectId,
  disciplineId: objectId.allow(null, ''),
  selectedSubjects: Joi.array().items(objectId),
  isFullPackage: Joi.boolean(),
  discountAmount: Joi.number().min(0),
  monthlyFeeDiscount: Joi.number().min(0),
  admissionFeeDiscount: Joi.number().min(0),
  ...feeReliefFields,
  defaultChargeIds: Joi.array().items(objectId),
  status: Joi.string().valid('pending_fee', 'active', 'inactive', 'suspended'),
  dateOfBirth: Joi.date(),
  nationality: Joi.string().trim(),
  guardianName: Joi.string().allow('').trim(),
  guardianRelation: Joi.string().allow('').trim(),
  fatherGuardianCnic: Joi.string().allow('').trim(),
  guardianOccupation: Joi.string().allow('').trim(),
  guardianWorkAddress: Joi.string().allow('').trim(),
  guardianEmail: Joi.string().trim().allow('').empty('').email({ tlds: { allow: false } }),
  studentEmail: Joi.string().trim().allow('').empty('').email({ tlds: { allow: false } }),
  postalAddress: Joi.string().allow('').trim(),
  contactPhoneRes: Joi.string().allow('').trim(),
  mobileNo: Joi.string().trim(),
  permanentAddress: Joi.string().allow('').trim(),
  currentSchoolCollege: Joi.string().allow('').trim(),
  academicHistory: Joi.array().items(academicRecord),
  address: Joi.string().allow('').trim(),
}).min(1);

const academyFeePay = Joi.object({
  paymentMethod: Joi.string().valid('cash', 'bank_transfer', 'online', 'other').default('cash'),
  paymentSlipNumber: Joi.string().trim().allow('').max(100).optional(),
  notes: Joi.string().allow('').optional(),
  paidAt: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

const FEE_ADJUSTMENT_KINDS = ['discount', 'partial_month', 'late_fine', 'other'];

const academyFeePayMany = Joi.object({
  feeRecordIds: Joi.array().items(objectId).min(1).max(24).required(),
  /** Cash received now; less than the total due records an installment. */
  amountReceived: Joi.number().min(0).max(100000000).optional(),
  adjustments: Joi.array()
    .items(
      Joi.object({
        feeRecordId: objectId.required(),
        kind: Joi.string().valid(...FEE_ADJUSTMENT_KINDS).required(),
        amount: Joi.number().positive().max(10000000).required(),
        reason: Joi.string().trim().min(2).max(300).required(),
      })
    )
    .max(24)
    .default([]),
  paymentMethod: Joi.string().valid('cash', 'bank_transfer', 'online', 'other').default('cash'),
  paymentSlipNumber: Joi.string().trim().allow('').max(100).optional(),
  notes: Joi.string().allow('').optional(),
  paidAt: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

const academyFeeAdvance = Joi.object({
  studentId: objectId.required(),
  months: Joi.array()
    .items(
      Joi.object({
        month: Joi.number().integer().min(1).max(12).required(),
        year: Joi.number().integer().min(2000).max(2100).required(),
      })
    )
    .min(1)
    .max(12)
    .required(),
  /** Total shown to the cashier; refused when the fee changed in between. */
  expectedTotal: Joi.number().positive().max(100000000).required(),
  /** Charges ticked in the window: saved on the student, taken out of the agreed fee. */
  chargeIds: Joi.array().items(objectId).max(50),
  paymentMethod: Joi.string().valid('cash', 'bank_transfer', 'online', 'other').default('cash'),
  paymentSlipNumber: Joi.string().trim().allow('').max(100).optional(),
  notes: Joi.string().trim().allow('').max(500).optional(),
  paidAt: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

const academyFeeApplyCharges = Joi.object({
  feeRecordIds: Joi.array().items(objectId).min(1).max(24).required(),
  chargeIds: Joi.array().items(objectId).max(50).default([]),
});

const academyFeeGenerate = Joi.object({
  month: Joi.number().integer().min(1).max(12).required(),
  year: Joi.number().integer().min(2000).max(2100).required(),
  classId: objectId.optional(),
});

const academyFeeResyncCharges = Joi.object({
  studentId: objectId.optional(),
  classId: objectId.optional(),
  sessionId: objectId.optional(),
  month: Joi.number().integer().min(1).max(12).optional(),
  year: Joi.number().integer().min(2000).max(2100).optional(),
});

const academyFeeStationery = Joi.object({
  studentId: objectId.required(),
  amount: Joi.number().positive().max(1_000_000).required(),
  month: Joi.number().integer().min(1).max(12).optional(),
  year: Joi.number().integer().min(2000).max(2100).optional(),
  notes: Joi.string().allow('').trim().max(500).optional(),
});

const academyFeePatch = Joi.object({
  amount: Joi.number().min(0).max(1_000_000),
  notes: Joi.string().allow('').trim().max(500),
  dueDate: Joi.alternatives().try(
    Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/),
    Joi.valid(null, '')
  ),
  status: Joi.string().valid('pending', 'overdue'),
  paymentMethod: Joi.string().valid('cash', 'bank_transfer', 'online', 'other'),
  paymentSlipNumber: Joi.string().trim().allow('').max(100),
  paidAt: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/),
}).min(1);

const academyFeeReverse = Joi.object({
  reason: Joi.string().trim().min(3).max(500).required(),
});

const academyFeeWaive = Joi.object({
  reason: Joi.string().trim().min(3).max(500).required(),
});
const academyFeeUnwaive = Joi.object({
  reason: Joi.string().trim().min(3).max(500).required(),
});

const academyFeeTransfer = Joi.object({
  targetStudentId: objectId.required(),
  targetFeeRecordId: objectId.optional(),
  reason: Joi.string().trim().min(3).max(500).required(),
});

const feeDefaultersQuery = Joi.object({
  page: Joi.number().integer().min(1),
  limit: Joi.number().integer().min(1).max(100),
  classId: objectId,
  month: Joi.number().integer().min(1).max(12),
  year: Joi.number().integer().min(2000).max(2100),
  search: Joi.string().trim().max(200).allow(''),
});

const feePaidExportQuery = Joi.object({
  classId: objectId,
  month: Joi.number().integer().min(1).max(12),
  year: Joi.number().integer().min(2000).max(2100),
  search: Joi.string().trim().max(200).allow(''),
  feeType: Joi.string().valid('admission', 'monthly', 'stationery'),
  format: Joi.string().valid('xlsx', 'pdf'),
  variant: Joi.string().valid('details', 'summary'),
});

const feeClassAccountsExportQuery = Joi.object({
  classId: objectId.required(),
  sectionId: objectId.required(),
  sessionId: objectId,
  format: Joi.string().valid('xlsx', 'pdf'),
});

const feeClassCollectionExportQuery = Joi.object({
  month: Joi.number().integer().min(1).max(12).required(),
  year: Joi.number().integer().min(2000).max(2100).required(),
  classId: objectId,
  sessionId: objectId,
  format: Joi.string().valid('xlsx', 'pdf'),
});

const academySalaryPay = Joi.object({
  paymentMethod: Joi.string().valid('cash', 'bank_transfer', 'online', 'other').optional(),
  notes: Joi.string().allow('').trim(),
  /** Required for percentage vouchers that still have amount 0. */
  amount: Joi.number().min(0).optional(),
});

const academySalaryPayBulk = Joi.object({
  ids: Joi.array().items(objectId).min(1).max(200).required(),
  paymentMethod: Joi.string().valid('cash', 'bank_transfer', 'online', 'other').optional(),
  notes: Joi.string().allow('').trim().optional(),
});

const academySalaryAmount = Joi.object({
  amount: Joi.number().min(0).required(),
});

const academySalaryGenerate = Joi.object({
  month: Joi.number().integer().min(1).max(12).required(),
  year: Joi.number().integer().min(2000).max(2100).required(),
  roleName: Joi.string().valid('teacher', 'accountant', 'non_teaching_staff').optional(),
});

const staffAdvanceCreate = Joi.object({
  staffId: objectId.required(),
  type: Joi.string().valid('advance', 'loan').required(),
  amount: Joi.number().min(1).max(100_000_000).required(),
  installmentAmount: Joi.when('type', {
    is: 'loan',
    then: Joi.number().min(1).required(),
    otherwise: Joi.number().min(0).optional(),
  }),
  givenDate: Joi.date().optional(),
  startMonth: Joi.number().integer().min(1).max(12).optional(),
  startYear: Joi.number().integer().min(2000).max(2100).optional(),
  paymentMethod: Joi.string().valid('cash', 'bank_transfer', 'online', 'other').optional(),
  notes: Joi.string().allow('').trim().max(500).optional(),
});

const staffAdvancePatch = Joi.object({
  amount: Joi.number().min(1).max(100_000_000),
  installmentAmount: Joi.number().min(1),
  givenDate: Joi.date(),
  startMonth: Joi.number().integer().min(1).max(12),
  startYear: Joi.number().integer().min(2000).max(2100),
  paymentMethod: Joi.string().valid('cash', 'bank_transfer', 'online', 'other'),
  notes: Joi.string().allow('').trim().max(500),
}).min(1);

const staffAdvanceRepay = Joi.object({
  amount: Joi.number().min(1).required(),
  paidAt: Joi.date().optional(),
  notes: Joi.string().allow('').trim().max(300).optional(),
});

/** null = back to automatic deduction. */
const academySalaryDeduction = Joi.object({
  amount: Joi.number().min(0).allow(null).required(),
});

const openingBalanceBody = Joi.object({
  amount: Joi.number().min(0).max(1_000_000_000).required(),
  asOf: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/),
  sessionId: Joi.string().hex().length(24).required(),
});

const academyExpenseBody = Joi.object({
  title: Joi.string().trim().required(),
  category: Joi.string().trim().max(60).default('other'),
  categoryOther: Joi.string().allow('').trim().max(80),
  amount: Joi.number().min(0).required(),
  expenseDate: Joi.date().required(),
  vendor: Joi.string().allow('').trim(),
  description: Joi.string().allow('').trim(),
  paymentMethod: Joi.string().valid('cash', 'bank_transfer', 'online', 'cheque', 'other').optional(),
  referenceNumber: Joi.string().allow('').trim(),
  status: Joi.string().valid('paid', 'planned').optional(),
});

const expenseCategoryBody = Joi.object({
  name: Joi.string().trim().min(1).max(80).required(),
  description: Joi.string().allow('').trim().max(160).optional(),
  isActive: Joi.boolean().optional(),
});

const expenseCategoryPatch = Joi.object({
  name: Joi.string().trim().min(1).max(80),
  description: Joi.string().allow('').trim().max(160),
  isActive: Joi.boolean(),
}).min(1);

const concessionCategoryBody = Joi.object({
  name: Joi.string().trim().min(1).max(80).required(),
  description: Joi.string().allow('').trim().max(160).optional(),
  discountPercent: Joi.number().min(0).max(100).required(),
  isActive: Joi.boolean().optional(),
});

const concessionCategoryPatch = Joi.object({
  name: Joi.string().trim().min(1).max(80),
  description: Joi.string().allow('').trim().max(160),
  discountPercent: Joi.number().min(0).max(100),
  isActive: Joi.boolean(),
}).min(1);

const academyExpensePatch = Joi.object({
  title: Joi.string().trim(),
  category: Joi.string().trim().max(60),
  categoryOther: Joi.string().allow('').trim().max(80),
  amount: Joi.number().min(0),
  expenseDate: Joi.date(),
  vendor: Joi.string().allow('').trim(),
  description: Joi.string().allow('').trim(),
  paymentMethod: Joi.string().valid('cash', 'bank_transfer', 'online', 'cheque', 'other'),
  referenceNumber: Joi.string().allow('').trim(),
  status: Joi.string().valid('paid', 'planned'),
}).min(1);

const feePreview = Joi.object({
  classId: objectId.required(),
  selectedSubjects: Joi.array().items(objectId).default([]),
  isFullPackage: Joi.boolean().default(false),
  discountAmount: Joi.number().min(0).default(0),
  monthlyFeeDiscount: Joi.number().min(0).default(0),
  admissionFeeDiscount: Joi.number().min(0).default(0),
  ...feeReliefFields,
});

const discountReportQuery = Joi.object({
  page: Joi.number().integer().min(1),
  limit: Joi.number().integer().min(1).max(100),
  classId: objectId,
  search: Joi.string().trim().max(200).allow(''),
  from: Joi.date(),
  to: Joi.date(),
  reliefType: Joi.string().valid('', 'concession', 'exemption', 'legacy', 'none'),
  concessionCategory: Joi.string().trim().lowercase().allow('').max(100),
});

const {
  ALL_ASSESSMENT_TYPE_KEYS: assessmentTypes,
} = require('../config/assessmentTaxonomy');

const academyAssessmentBody = Joi.object({
  subjectId: objectId.allow(null, ''),
  title: Joi.string().trim().required(),
  assessmentType: Joi.string().valid(...assessmentTypes).default('weekly'),
  examDate: Joi.date().required(),
  totalMarks: Joi.number().min(1).required(),
  obtainedMarks: Joi.number().min(0).max(Joi.ref('totalMarks')).required().messages({
    'number.max': 'Obtained marks cannot exceed total marks',
  }),
  remarks: Joi.string().allow('').trim(),
});

const academyAssessmentPatch = Joi.object({
  subjectId: objectId.allow(null, ''),
  title: Joi.string().trim(),
  assessmentType: Joi.string().valid(...assessmentTypes),
  examDate: Joi.date(),
  totalMarks: Joi.number().min(1),
  obtainedMarks: Joi.number().min(0),
  remarks: Joi.string().allow('').trim(),
})
  .min(1)
  .custom((value, helpers) => {
    if (
      value.obtainedMarks != null &&
      value.totalMarks != null &&
      Number(value.obtainedMarks) > Number(value.totalMarks)
    ) {
      return helpers.error('any.custom', {
        message: 'Obtained marks cannot exceed total marks',
      });
    }
    return value;
  });

const academyAssessmentSessionQuery = Joi.object({
  classId: objectId.required(),
  subjectId: objectId.required(),
  title: Joi.string().trim().allow(''),
  assessmentType: Joi.string().valid(...assessmentTypes),
  examDate: Joi.date(),
});

const recurrenceTypes = ['once', 'daily', 'weekly', 'monthly'];

const academyClassTestBody = Joi.object({
  classId: objectId.required(),
  subjectId: objectId.required(),
  title: Joi.string().trim().min(1).required(),
  assessmentType: Joi.string().valid(...assessmentTypes).required(),
  examDate: Joi.date().required(),
  testTime: Joi.string()
    .trim()
    .pattern(/^([01]?\d|2[0-3]):[0-5]\d$/)
    .default('09:00'),
  totalMarks: Joi.number().min(1).required(),
  recurrence: Joi.string().valid(...recurrenceTypes).default('once'),
  seriesCount: Joi.when('recurrence', {
    is: 'once',
    then: Joi.forbidden(),
    otherwise: Joi.number().integer().min(2).max(52),
  }),
});

const academyClassTestMarksBody = Joi.object({
  entries: Joi.array()
    .items(
      Joi.object({
        studentId: objectId.required(),
        assessmentId: objectId.optional(),
        obtainedMarks: Joi.alternatives().try(Joi.number().min(-1), Joi.string().allow('')),
        isAbsent: Joi.boolean().optional(),
        remarks: Joi.string().allow('').trim(),
        testPaperImage: Joi.string().max(2048).allow('').trim(),
      })
    )
    .min(1)
    .required(),
});

const academyAssessmentBulkBody = Joi.object({
  classId: objectId.required(),
  subjectId: objectId.required(),
  title: Joi.string().trim().required(),
  assessmentType: Joi.string().valid(...assessmentTypes).required(),
  examDate: Joi.date().required(),
  totalMarks: Joi.number().min(1).required(),
  entries: Joi.array()
    .items(
      Joi.object({
        studentId: objectId.required(),
        assessmentId: objectId.optional(),
        obtainedMarks: Joi.alternatives().try(Joi.number().min(-1), Joi.string().allow('')),
        isAbsent: Joi.boolean().optional(),
        remarks: Joi.string().allow('').trim(),
      })
    )
    .min(1)
    .required(),
});

const academyAttendanceMark = Joi.object({
  // Keep the calendar day. isoDate() rewrites YYYY-MM-DD into a UTC timestamp,
  // which dayBounds then rejects.
  date: Joi.string()
    .pattern(/^\d{4}-\d{2}-\d{2}$/)
    .required()
    .messages({ 'string.pattern.base': 'date must be YYYY-MM-DD' }),
  entries: Joi.array()
    .items(
      Joi.object({
        studentId: objectId.required(),
        status: Joi.string().valid('present', 'absent', 'late', 'leave').required(),
        notes: Joi.string().allow('').trim(),
      })
    )
    .min(1)
    .required(),
});

const academyAttendanceConfirmAbsent = Joi.object({
  date: Joi.string()
    .pattern(/^\d{4}-\d{2}-\d{2}$/)
    .required()
    .messages({ 'string.pattern.base': 'date must be YYYY-MM-DD' }),
  classId: objectId.optional(),
  sectionId: objectId.optional(),
  sessionId: objectId.optional(),
}).or('classId', 'sessionId');

const academySessionImportBody = Joi.object({
  sourceSessionId: objectId.required(),
  classIds: Joi.array().items(objectId).optional(),
  includeFeeStructure: Joi.boolean().default(true),
});

module.exports = {
  academyClassBody,
  academyClassPatch,
  academySubjectBody,
  academySubjectPatch,
  academySubjectBulkChoiceBody,
  academySectionBody,
  academySectionPatch,
  academyDisciplineBody,
  academyDisciplinePatch,
  academyFeeStructureBody,
  academyFeeStructurePatch,
  academyAdditionalChargeBody,
  academyAdditionalChargePatch,
  academyStudentRegister,
  academyStudentProvisional,
  academyStudentActivate,
  academyEnrollmentVoucher,
  academyAssignSection,
  academyChangeSection,
  academyStudentDirectRegister,
  academyStudentPatch,
  academyFeePay,
  academyFeePayMany,
  academyFeeAdvance,
  academyFeeApplyCharges,
  academyFeeGenerate,
  academyFeeResyncCharges,
  academyFeeStationery,
  academyFeePatch,
  academyFeeReverse,
  academyFeeWaive,
  academyFeeUnwaive,
  academyFeeTransfer,
  feeDefaultersQuery,
  feePaidExportQuery,
  feeClassAccountsExportQuery,
  feeClassCollectionExportQuery,
  academySalaryPay,
  academySalaryPayBulk,
  academySalaryAmount,
  academySalaryGenerate,
  staffAdvanceCreate,
  staffAdvancePatch,
  staffAdvanceRepay,
  academySalaryDeduction,
  openingBalanceBody,
  academyExpenseBody,
  academyExpensePatch,
  expenseCategoryBody,
  expenseCategoryPatch,
  concessionCategoryBody,
  concessionCategoryPatch,
  feePreview,
  discountReportQuery,
  academyAssessmentBody,
  academyAssessmentPatch,
  academyAssessmentSessionQuery,
  academyAssessmentBulkBody,
  academyClassTestBody,
  academyClassTestMarksBody,
  academyAttendanceMark,
  academyAttendanceConfirmAbsent,
  academySessionImportBody,
};
