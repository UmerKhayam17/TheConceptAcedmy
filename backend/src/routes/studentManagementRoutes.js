const { Router } = require('express');
const { protect } = require('../middleware/auth');
const {
  requirePermission,
  requireAnyPermission,
  requireFeeReadAccess,
  requireModulePermission,
  hasLegacyOrModulePermission,
} = require('../middleware/permissions');
const { hasModulePermission } = require('../modules');
const { isSystemAdmin } = require('../utils/systemAdmin');
const ApiError = require('../utils/ApiError');
const { validate } = require('../middleware/validate');
const schemas = require('../validators/academySchemas');

const classCtrl = require('../controllers/academy/academyClassController');
const subjectCtrl = require('../controllers/academy/academySubjectController');
const sectionCtrl = require('../controllers/academy/academySectionController');
const feeStructureCtrl = require('../controllers/academy/academyFeeStructureController');
const studentCtrl = require('../controllers/academy/academyStudentController');
const feeCtrl = require('../controllers/academy/academyFeeController');
const salaryCtrl = require('../controllers/academy/academySalaryController');
const expenseCtrl = require('../controllers/academy/academyExpenseController');
const advanceCtrl = require('../controllers/academy/academyStaffAdvanceController');
const concessionCategoryCtrl = require('../controllers/academy/academyConcessionCategoryController');
const attendanceCtrl = require('../controllers/academy/academyAttendanceController');
const assessmentCtrl = require('../controllers/academy/academyAssessmentController');
const classTestCtrl = require('../controllers/academy/academyClassTestController');
const dashboardCtrl = require('../controllers/academy/academyDashboardController');
const { uploadImage, uploadPaymentSlip } = require('../middleware/uploadImage');

function normalizeFeePayBody(req, _res, next) {
  const raw = req.body?.feeRecordIds;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        req.body.feeRecordIds = Array.isArray(parsed) ? parsed : [];
      } catch {
        req.body.feeRecordIds = [];
      }
    } else {
      req.body.feeRecordIds = trimmed ? [trimmed] : [];
    }
  }
  const rawAdjustments = req.body?.adjustments;
  if (typeof rawAdjustments === 'string') {
    try {
      const parsed = JSON.parse(rawAdjustments || '[]');
      req.body.adjustments = Array.isArray(parsed) ? parsed : [];
    } catch {
      req.body.adjustments = [];
    }
  }
  next();
}

/** Multipart bodies carry the month list as JSON text. */
function parseAdvanceMonths(req, _res, next) {
  for (const key of ['months', 'chargeIds']) {
    if (typeof req.body?.[key] === 'string') {
      try {
        req.body[key] = JSON.parse(req.body[key]);
      } catch {
        req.body[key] = [];
      }
    }
  }
  next();
}

const router = Router();
router.use(protect);

router.get(
  '/dashboard/overview',
  requireAnyPermission(
    'view_academy_fee_reports',
    'manage_academy_fees',
    'view_attendance',
    'manage_users'
  ),
  dashboardCtrl.overview
);

router.get(
  '/dashboard/finance',
  requireAnyPermission(
    'view_academy_fee_reports',
    'manage_academy_fees',
    'view_attendance',
    'manage_users'
  ),
  dashboardCtrl.finance
);

router.get(
  '/finance/balance-sheet.pdf',
  requireAnyPermission('view_academy_fee_reports', 'manage_academy_fees'),
  dashboardCtrl.balanceSheetPdf
);

router.get(
  '/finance/balance-sheet',
  requireAnyPermission('view_academy_fee_reports', 'manage_academy_fees'),
  dashboardCtrl.balanceSheet
);

router.get(
  '/finance/opening-balance',
  requireAnyPermission('view_academy_fee_reports', 'manage_academy_fees'),
  dashboardCtrl.openingBalance
);

router.put(
  '/finance/opening-balance',
  requireAnyPermission('manage_academy_fees'),
  validate(schemas.openingBalanceBody),
  dashboardCtrl.saveOpeningBalance
);

// Classes
router.get(
  '/classes',
  requireAnyPermission(
    'view_academy_students',
    'manage_academy_classes',
    'enter_exam_marks',
    'view_results'
  ),
  classCtrl.list
);
router.post('/classes', requirePermission('manage_academy_classes'), validate(schemas.academyClassBody), classCtrl.create);
router.patch(
  '/classes/:id',
  requirePermission('manage_academy_classes'),
  validate(schemas.academyClassPatch),
  classCtrl.update
);
router.delete('/classes/:id', requirePermission('manage_academy_classes'), classCtrl.remove);
router.get(
  '/classes/:id',
  requireAnyPermission('view_academy_students', 'manage_academy_classes'),
  classCtrl.getOne
);
router.get(
  '/classes/:id/record',
  requireAnyPermission('view_academy_students', 'manage_academy_classes'),
  classCtrl.getRecord
);

// Sections
router.get(
  '/sections',
  requireAnyPermission(
    'view_academy_students',
    'manage_academy_classes',
    'manage_academy_students',
    'enter_exam_marks',
    'view_results'
  ),
  sectionCtrl.listBySession
);
router.get(
  '/classes/:classId/sections',
  requireAnyPermission(
    'view_academy_students',
    'manage_academy_classes',
    'manage_academy_students',
    'enter_exam_marks',
    'view_results'
  ),
  sectionCtrl.listByClass
);
router.post(
  '/sections',
  requirePermission('manage_academy_classes'),
  validate(schemas.academySectionBody),
  sectionCtrl.create
);
router.patch(
  '/sections/:id',
  requirePermission('manage_academy_classes'),
  validate(schemas.academySectionPatch),
  sectionCtrl.update
);
router.delete('/sections/:id', requirePermission('manage_academy_classes'), sectionCtrl.remove);

// Subjects
router.get(
  '/classes/:classId/subjects',
  requireAnyPermission(
    'view_academy_students',
    'manage_academy_subjects',
    'enter_exam_marks',
    'view_results'
  ),
  subjectCtrl.listByClass
);
router.post(
  '/subjects',
  requirePermission('manage_academy_subjects'),
  validate(schemas.academySubjectBody),
  subjectCtrl.create
);
router.post(
  '/classes/:classId/subjects/bulk-choice',
  requirePermission('manage_academy_subjects'),
  validate(schemas.academySubjectBulkChoiceBody),
  subjectCtrl.createBulkChoice
);
router.post(
  '/classes/:classId/subjects/defaults',
  requirePermission('manage_academy_subjects'),
  subjectCtrl.createDefaults
);
router.post(
  '/classes/:classId/subjects/apply-salary-weights',
  requirePermission('manage_academy_subjects'),
  subjectCtrl.applySalaryWeights
);
router.get(
  '/classes/:classId/enrollment-subjects',
  requireAnyPermission('view_academy_students', 'manage_academy_students', 'manage_academy_subjects'),
  subjectCtrl.enrollmentLayout
);
router.get(
  '/classes/:classId/choice-groups',
  requireAnyPermission('view_academy_students', 'manage_academy_subjects', 'manage_academy_students'),
  subjectCtrl.listChoiceGroups
);
router.patch(
  '/subjects/:id',
  requirePermission('manage_academy_subjects'),
  validate(schemas.academySubjectPatch),
  subjectCtrl.update
);
router.delete('/subjects/:id', requirePermission('manage_academy_subjects'), subjectCtrl.remove);

// Disciplines / streams (Medical, Engineering, ICS — typically 1st & 2nd Year)
const disciplineCtrl = require('../controllers/academy/academyDisciplineController');
router.get(
  '/disciplines',
  requireAnyPermission(
    'view_academy_students',
    'manage_academy_subjects',
    'manage_academy_students',
    'manage_academy_classes'
  ),
  disciplineCtrl.list
);
router.get(
  '/classes/:classId/disciplines',
  requireAnyPermission(
    'view_academy_students',
    'manage_academy_subjects',
    'manage_academy_students',
    'manage_academy_classes'
  ),
  disciplineCtrl.listByClass
);
router.post(
  '/classes/:classId/disciplines/defaults',
  requirePermission('manage_academy_subjects'),
  disciplineCtrl.createDefaults
);
router.post(
  '/disciplines',
  requirePermission('manage_academy_subjects'),
  validate(schemas.academyDisciplineBody),
  disciplineCtrl.create
);
router.patch(
  '/disciplines/:id',
  requirePermission('manage_academy_subjects'),
  validate(schemas.academyDisciplinePatch),
  disciplineCtrl.update
);
router.delete(
  '/disciplines/:id',
  requirePermission('manage_academy_subjects'),
  disciplineCtrl.remove
);

// Fee structure
router.get(
  '/fee-structures',
  requireAnyPermission('view_academy_students', 'manage_academy_fee_structures'),
  feeStructureCtrl.list
);
router.get(
  '/fee-structures/class/:classId',
  requireAnyPermission('view_academy_students', 'manage_academy_fee_structures'),
  feeStructureCtrl.getByClass
);
router.post(
  '/fee-structures',
  requirePermission('manage_academy_fee_structures'),
  validate(schemas.academyFeeStructureBody),
  feeStructureCtrl.create
);
router.patch(
  '/fee-structures/:id',
  requirePermission('manage_academy_fee_structures'),
  validate(schemas.academyFeeStructurePatch),
  feeStructureCtrl.update
);
router.delete(
  '/fee-structures/:id',
  requirePermission('manage_academy_fee_structures'),
  feeStructureCtrl.remove
);

const additionalChargeCtrl = require('../controllers/academy/academyAdditionalChargeController');
router.get(
  '/additional-charges',
  requireAnyPermission('view_academy_students', 'manage_academy_fee_structures', 'manage_academy_fees'),
  additionalChargeCtrl.list
);
router.post(
  '/additional-charges',
  requireAnyPermission('manage_academy_fee_structures', 'manage_academy_fees'),
  validate(schemas.academyAdditionalChargeBody),
  additionalChargeCtrl.create
);
router.patch(
  '/additional-charges/:id',
  requireAnyPermission('manage_academy_fee_structures', 'manage_academy_fees'),
  validate(schemas.academyAdditionalChargePatch),
  additionalChargeCtrl.update
);
router.delete(
  '/additional-charges/:id',
  requireAnyPermission('manage_academy_fee_structures', 'manage_academy_fees'),
  additionalChargeCtrl.remove
);
router.post(
  '/fee-structures/preview',
  requireAnyPermission('view_academy_students', 'manage_academy_students'),
  validate(schemas.feePreview),
  feeStructureCtrl.preview
);

// Students
router.post(
  '/students/preview-fees',
  requireAnyPermission('manage_academy_students', 'view_academy_students'),
  validate(schemas.feePreview),
  studentCtrl.previewFees
);
router.post(
  '/students/provisional',
  requireAnyPermission('temporary_register_student', 'manage_academy_students', 'activate_student'),
  validate(schemas.academyStudentProvisional),
  studentCtrl.registerProvisional
);
router.post(
  '/students',
  requirePermission('manage_academy_students'),
  validate(schemas.academyStudentRegister),
  studentCtrl.register
);
router.post(
  '/students/direct',
  requireAnyPermission('activate_student', 'manage_academy_students'),
  validate(schemas.academyStudentDirectRegister),
  studentCtrl.registerDirect
);
router.get(
  '/students/export',
  requirePermission('view_academy_students'),
  studentCtrl.exportStudents
);
router.get('/students', requirePermission('view_academy_students'), studentCtrl.list);
router.post(
  '/students/provision-parent-portals',
  requireAnyPermission('manage_users', 'manage_academy_students', 'activate_student'),
  studentCtrl.provisionParentPortals
);
router.get(
  '/students/discount-report',
  requireAnyPermission('view_academy_fee_reports', 'manage_academy_fees'),
  validate(schemas.discountReportQuery, 'query'),
  studentCtrl.discountReport
);
router.get('/students/:id/record', requirePermission('view_academy_students'), studentCtrl.getRecord);
router.get('/class-subject-report.pdf', requirePermission('view_academy_students'), studentCtrl.classSubjectReportPdf);
router.get('/students/:id/subject-report', requirePermission('view_academy_students'), studentCtrl.subjectReport);
router.get('/students/:id/subject-report.pdf', requirePermission('view_academy_students'), studentCtrl.subjectReportPdf);
router.get(
  '/class-tests',
  requireAnyPermission('view_academy_students', 'enter_exam_marks', 'view_results'),
  classTestCtrl.list
);
router.post(
  '/class-tests',
  requireAnyPermission('enter_exam_marks', 'manage_academy_students'),
  validate(schemas.academyClassTestBody),
  classTestCtrl.create
);
router.get(
  '/class-tests/:id/entry',
  requireAnyPermission('view_academy_students', 'enter_exam_marks', 'view_results'),
  classTestCtrl.getEntry
);
router.get(
  '/class-tests/:id/award-list.pdf',
  requireAnyPermission('view_academy_students', 'enter_exam_marks', 'view_results'),
  classTestCtrl.awardListPdf
);
router.post(
  '/class-tests/:id/publish-results',
  requirePermission('enter_exam_marks'),
  classTestCtrl.publishResults
);
router.post(
  '/class-tests/:id/unpublish-results',
  requirePermission('enter_exam_marks'),
  classTestCtrl.unpublishResults
);
router.get(
  '/class-tests/:id/marks-report.pdf',
  requireAnyPermission('view_academy_students', 'enter_exam_marks', 'view_results'),
  classTestCtrl.marksReportPdf
);
router.get(
  '/class-tests/:id/toppers.pdf',
  requireAnyPermission('view_academy_students', 'enter_exam_marks', 'view_results'),
  classTestCtrl.toppersPdf
);
router.post(
  '/class-tests/:id/students/:studentId/test-paper',
  requireAnyPermission('enter_exam_marks', 'manage_academy_students'),
  uploadImage.single('testPaper'),
  classTestCtrl.uploadTestPaper
);
router.post(
  '/class-tests/:id/marks',
  requireAnyPermission('enter_exam_marks', 'manage_academy_students'),
  validate(schemas.academyClassTestMarksBody),
  classTestCtrl.saveMarks
);
router.delete(
  '/class-tests/:id',
  requireAnyPermission('enter_exam_marks', 'manage_academy_students'),
  classTestCtrl.remove
);
router.get(
  '/assessments/class-entry',
  requireAnyPermission('view_academy_students', 'enter_exam_marks', 'view_results'),
  validate(schemas.academyAssessmentSessionQuery, 'query'),
  assessmentCtrl.classEntry
);
router.post(
  '/assessments/bulk',
  requireAnyPermission('enter_exam_marks', 'manage_academy_students'),
  validate(schemas.academyAssessmentBulkBody),
  assessmentCtrl.bulkSave
);
router.get(
  '/students/:studentId/assessments',
  requirePermission('view_academy_students'),
  assessmentCtrl.list
);
router.post(
  '/students/:studentId/assessments',
  requireAnyPermission('enter_exam_marks', 'manage_academy_students'),
  validate(schemas.academyAssessmentBody),
  assessmentCtrl.create
);
router.patch(
  '/assessments/:id',
  requireAnyPermission('enter_exam_marks', 'manage_academy_students'),
  validate(schemas.academyAssessmentPatch),
  assessmentCtrl.update
);
router.delete(
  '/assessments/:id',
  requireAnyPermission('enter_exam_marks', 'manage_academy_students'),
  assessmentCtrl.remove
);
router.get('/students/:id', requirePermission('view_academy_students'), studentCtrl.getById);
router.post(
  '/students/:id/activate',
  requireAnyPermission('activate_student', 'manage_academy_fees', 'manage_academy_students'),
  validate(schemas.academyStudentActivate),
  studentCtrl.activate
);
router.post(
  '/students/:id/enrollment-voucher',
  requireAnyPermission('activate_student', 'manage_academy_fees', 'manage_academy_students'),
  validate(schemas.academyEnrollmentVoucher),
  studentCtrl.prepareEnrollmentVoucher
);
router.post(
  '/students/:id/assign-section',
  requireAnyPermission('activate_student', 'manage_academy_fees', 'manage_academy_students'),
  validate(schemas.academyAssignSection),
  studentCtrl.assignSection
);
router.post(
  '/students/:id/change-section',
  requirePermission('manage_academy_students'),
  validate(schemas.academyChangeSection),
  studentCtrl.changeSection
);
router.post(
  '/students/:id/photo',
  requirePermission('manage_academy_students'),
  uploadImage.single('photo'),
  studentCtrl.uploadPhoto
);
router.patch(
  '/students/:id',
  requirePermission('manage_academy_students'),
  validate(schemas.academyStudentPatch),
  studentCtrl.update
);
router.delete('/students/:id', requirePermission('manage_academy_students'), studentCtrl.remove);

// Fee management
router.get(
  '/fees/summary',
  requireFeeReadAccess(),
  feeCtrl.summary
);
router.get(
  '/fees/defaulters/summary',
  requireAnyPermission('view_academy_fee_reports', 'manage_academy_fees'),
  feeCtrl.defaultersSummary
);
router.get(
  '/fees/defaulters/export',
  requireAnyPermission('view_academy_fee_reports', 'manage_academy_fees'),
  feeCtrl.exportDefaulters
);
router.get(
  '/fees/defaulters/export-month-wise',
  requireAnyPermission('view_academy_fee_reports', 'manage_academy_fees'),
  feeCtrl.exportDefaultersMonthWise
);
router.get(
  '/fees/defaulters',
  requireAnyPermission('view_academy_fee_reports', 'manage_academy_fees'),
  feeCtrl.defaulters
);
router.get(
  '/fees/paid/export',
  requireAnyPermission('view_academy_fee_reports', 'manage_academy_fees'),
  validate(schemas.feePaidExportQuery),
  feeCtrl.exportPaidFees
);
router.get(
  '/fees/paid/export-report',
  requireAnyPermission('view_academy_fee_reports', 'manage_academy_fees'),
  validate(schemas.feePaidExportQuery),
  feeCtrl.exportPaidFeesReport
);
router.get(
  '/fees/class-accounts/export-report',
  requireAnyPermission('view_academy_fee_reports', 'manage_academy_fees'),
  validate(schemas.feeClassAccountsExportQuery, 'query'),
  feeCtrl.exportClassAccountsReport
);
router.get(
  '/fees/class-collection/export-report',
  requireAnyPermission('view_academy_fee_reports', 'manage_academy_fees'),
  validate(schemas.feeClassCollectionExportQuery, 'query'),
  feeCtrl.exportClassCollectionReport
);
router.get(
  '/fees',
  requireFeeReadAccess(),
  feeCtrl.list
);
router.post(
  '/fees/generate',
  requirePermission('manage_academy_fees'),
  validate(schemas.academyFeeGenerate),
  feeCtrl.generate
);
router.post(
  '/fees/stationery',
  requirePermission('manage_academy_fees'),
  validate(schemas.academyFeeStationery),
  feeCtrl.addStationery
);
router.post(
  '/fees/resync-charges',
  requirePermission('manage_academy_fees'),
  validate(schemas.academyFeeResyncCharges),
  feeCtrl.resyncCharges
);
router.get(
  '/fees/challan/:studentId',
  requireFeeReadAccess(),
  feeCtrl.challan
);
router.post(
  '/fees/challan/:studentId/share-link',
  requireAnyPermission('view_academy_fee_reports', 'manage_academy_fees'),
  feeCtrl.challanShareLink
);
router.post(
  '/fees/defaulters/:studentId/reminder-sent',
  requireAnyPermission('view_academy_fee_reports', 'manage_academy_fees'),
  feeCtrl.markFeeReminderSent
);
router.post(
  '/fees/apply-charges',
  requirePermission('manage_academy_fees'),
  validate(schemas.academyFeeApplyCharges),
  feeCtrl.applyCharges
);
router.get(
  '/fees/:id/receipt',
  requireFeeReadAccess(),
  feeCtrl.receipt
);
router.post(
  '/fees/pay',
  requirePermission('manage_academy_fees'),
  uploadPaymentSlip.single('slip'),
  normalizeFeePayBody,
  validate(schemas.academyFeePayMany),
  feeCtrl.payMany
);
router.get(
  '/fees/advance/:studentId',
  requirePermission('manage_academy_fees'),
  feeCtrl.advanceQuote
);
router.post(
  '/fees/advance',
  requirePermission('manage_academy_fees'),
  uploadPaymentSlip.single('slip'),
  parseAdvanceMonths,
  validate(schemas.academyFeeAdvance),
  feeCtrl.payAdvance
);
router.patch(
  '/fees/:id/pay',
  requirePermission('manage_academy_fees'),
  validate(schemas.academyFeePay),
  feeCtrl.pay
);
router.post(
  '/fees/:id/reverse',
  requirePermission('manage_academy_fees'),
  validate(schemas.academyFeeReverse),
  feeCtrl.reverse
);
router.post(
  '/fees/:id/waive',
  requirePermission('manage_academy_fees'),
  validate(schemas.academyFeeWaive),
  feeCtrl.waive
);
router.post(
  '/fees/:id/unwaive',
  requirePermission('manage_academy_fees'),
  validate(schemas.academyFeeUnwaive),
  feeCtrl.unwaive
);
router.post(
  '/fees/:id/refund',
  requirePermission('manage_academy_fees'),
  validate(schemas.academyFeeReverse),
  feeCtrl.refund
);
router.post(
  '/fees/:id/transfer',
  requirePermission('manage_academy_fees'),
  validate(schemas.academyFeeTransfer),
  feeCtrl.transfer
);
router.patch(
  '/fees/:id',
  requirePermission('manage_academy_fees'),
  uploadPaymentSlip.single('slip'),
  validate(schemas.academyFeePatch),
  feeCtrl.update
);
router.get(
  '/fees/student/:studentId',
  requireFeeReadAccess(),
  feeCtrl.studentHistory
);

// Teacher / staff salary
router.get(
  '/salaries/summary',
  requireAnyPermission('view_academy_salaries', 'manage_academy_salaries'),
  salaryCtrl.summary
);
router.get(
  '/salaries',
  requireAnyPermission('view_academy_salaries', 'manage_academy_salaries'),
  salaryCtrl.list
);
router.get(
  '/salaries/export-report',
  requireAnyPermission('view_academy_salaries', 'manage_academy_salaries'),
  salaryCtrl.exportReport
);
router.get(
  '/salaries/export-slips',
  requireAnyPermission('view_academy_salaries', 'manage_academy_salaries'),
  salaryCtrl.exportSlips
);
router.get(
  '/salaries/:id',
  requireAnyPermission('view_academy_salaries', 'manage_academy_salaries'),
  salaryCtrl.getOne
);
router.get(
  '/salaries/:id/slip',
  requireAnyPermission('view_academy_salaries', 'manage_academy_salaries'),
  salaryCtrl.exportSlip
);
router.post(
  '/salaries/generate',
  requirePermission('manage_academy_salaries'),
  validate(schemas.academySalaryGenerate),
  salaryCtrl.generate
);
router.post(
  '/salaries/recalculate',
  requirePermission('manage_academy_salaries'),
  validate(schemas.academySalaryGenerate),
  salaryCtrl.recalculate
);
router.patch(
  '/salaries/:id/amount',
  requirePermission('manage_academy_salaries'),
  validate(schemas.academySalaryAmount),
  salaryCtrl.updateAmount
);
router.post(
  '/salaries/pay-bulk',
  requirePermission('manage_academy_salaries'),
  validate(schemas.academySalaryPayBulk),
  salaryCtrl.payBulk
);
router.patch(
  '/salaries/:id/pay',
  requirePermission('manage_academy_salaries'),
  validate(schemas.academySalaryPay),
  salaryCtrl.pay
);
router.patch(
  '/salaries/:id/deduction',
  requirePermission('manage_academy_salaries'),
  validate(schemas.academySalaryDeduction),
  advanceCtrl.setVoucherDeduction
);

// Staff advances & loans (recovered from salary vouchers)
router.get(
  '/staff-advances/summary',
  requireModulePermission('staffAdvance', ['view', 'create', 'edit', 'delete', 'record']),
  advanceCtrl.summary
);
router.get(
  '/staff-advances',
  requireModulePermission('staffAdvance', ['view', 'create', 'edit', 'delete', 'record']),
  advanceCtrl.list
);
router.get(
  '/staff-advances/export-report',
  requireModulePermission('staffAdvance', ['view', 'create', 'edit', 'delete', 'record']),
  advanceCtrl.exportReport
);
router.get(
  '/staff-advances/:id',
  requireModulePermission('staffAdvance', ['view', 'create', 'edit', 'delete', 'record']),
  advanceCtrl.getOne
);
router.post(
  '/staff-advances',
  requireModulePermission('staffAdvance', 'create'),
  validate(schemas.staffAdvanceCreate),
  advanceCtrl.create
);
router.patch(
  '/staff-advances/:id',
  requireModulePermission('staffAdvance', 'edit'),
  validate(schemas.staffAdvancePatch),
  advanceCtrl.update
);
router.post(
  '/staff-advances/:id/repay',
  requireModulePermission('staffAdvance', 'record'),
  validate(schemas.staffAdvanceRepay),
  advanceCtrl.repay
);
router.post(
  '/staff-advances/:id/cancel',
  requireModulePermission('staffAdvance', 'delete'),
  advanceCtrl.cancel
);

function canReadExpenseCategories(req, res, next) {
  if (isSystemAdmin(req.user)) return next();
  if (hasModulePermission(req.user, 'expenseCategories', 'view')) return next();
  if (hasModulePermission(req.user, 'academyExpense', 'view')) return next();
  if (hasLegacyOrModulePermission(req.user, 'view_academy_expenses')) return next();
  if (hasLegacyOrModulePermission(req.user, 'manage_academy_expenses')) return next();
  return next(new ApiError(403, 'You do not have permission for this action'));
}

// Expense categories (configured in Academic Setup, used by Academy Expenses)
router.get('/expense-categories', canReadExpenseCategories, expenseCtrl.listCategories);
router.post(
  '/expense-categories/seed',
  requireModulePermission('expenseCategories', 'create'),
  expenseCtrl.seedCategories
);
router.post(
  '/expense-categories',
  requireModulePermission('expenseCategories', 'create'),
  validate(schemas.expenseCategoryBody),
  expenseCtrl.createCategory
);
router.patch(
  '/expense-categories/:id',
  requireModulePermission('expenseCategories', 'edit'),
  validate(schemas.expenseCategoryPatch),
  expenseCtrl.updateCategory
);
router.delete(
  '/expense-categories/:id',
  requireModulePermission('expenseCategories', 'delete'),
  expenseCtrl.removeCategory
);

function canReadConcessionCategories(req, res, next) {
  if (isSystemAdmin(req.user)) return next();
  if (hasModulePermission(req.user, 'concessionCategories', 'view')) return next();
  if (hasLegacyOrModulePermission(req.user, 'manage_academy_fees')) return next();
  if (hasLegacyOrModulePermission(req.user, 'view_academy_fee_reports')) return next();
  return next(new ApiError(403, 'You do not have permission for this action'));
}

// Concession discount categories (Academic Setup — fee concession types + %)
router.get('/concession-categories', canReadConcessionCategories, concessionCategoryCtrl.listCategories);
router.post(
  '/concession-categories/seed',
  requireModulePermission('concessionCategories', 'create'),
  concessionCategoryCtrl.seedCategories
);
router.post(
  '/concession-categories',
  requireModulePermission('concessionCategories', 'create'),
  validate(schemas.concessionCategoryBody),
  concessionCategoryCtrl.createCategory
);
router.patch(
  '/concession-categories/:id',
  requireModulePermission('concessionCategories', 'edit'),
  validate(schemas.concessionCategoryPatch),
  concessionCategoryCtrl.updateCategory
);
router.delete(
  '/concession-categories/:id',
  requireModulePermission('concessionCategories', 'delete'),
  concessionCategoryCtrl.removeCategory
);

// Academy expenses
router.get(
  '/expenses/summary',
  requireAnyPermission('view_academy_expenses', 'manage_academy_expenses'),
  expenseCtrl.summary
);
router.get(
  '/expenses/export-report',
  requireAnyPermission('view_academy_expenses', 'manage_academy_expenses'),
  expenseCtrl.exportReport
);
router.get(
  '/expenses',
  requireAnyPermission('view_academy_expenses', 'manage_academy_expenses'),
  expenseCtrl.list
);
router.post(
  '/expenses',
  requirePermission('manage_academy_expenses'),
  validate(schemas.academyExpenseBody),
  expenseCtrl.create
);
router.patch(
  '/expenses/:id',
  requirePermission('manage_academy_expenses'),
  validate(schemas.academyExpensePatch),
  expenseCtrl.update
);
router.delete(
  '/expenses/:id',
  requirePermission('manage_academy_expenses'),
  expenseCtrl.remove
);

// Academy attendance (tuition students)
router.get(
  '/attendance/summary',
  requirePermission('view_attendance'),
  attendanceCtrl.summary
);
router.get(
  '/attendance/student/:studentId',
  requirePermission('view_attendance'),
  attendanceCtrl.studentMonth
);
router.get(
  '/attendance/export',
  requireAnyPermission('view_attendance', 'mark_attendance'),
  attendanceCtrl.exportAttendance
);
router.get(
  '/attendance/absent',
  requireAnyPermission('view_attendance', 'mark_attendance'),
  attendanceCtrl.listAbsent
);
router.get(
  '/attendance/day-summary',
  requireAnyPermission('view_attendance', 'mark_attendance'),
  attendanceCtrl.daySummary
);
router.get(
  '/attendance',
  requireAnyPermission('view_attendance', 'mark_attendance'),
  attendanceCtrl.list
);
router.post(
  '/attendance/mark',
  requirePermission('mark_attendance'),
  validate(schemas.academyAttendanceMark),
  attendanceCtrl.mark
);
router.post(
  '/attendance/confirm-absent-notify',
  requirePermission('mark_attendance'),
  validate(schemas.academyAttendanceConfirmAbsent),
  attendanceCtrl.confirmAbsentNotify
);

module.exports = router;
