const catchAsync = require('../../utils/catchAsync');
const planService = require('../../services/academy/assessmentPlanService');

const getPlan = catchAsync(async (req, res) => {
  const data = await planService.getPlan(req.params.sessionId);
  res.json({ success: true, data });
});

const addItem = catchAsync(async (req, res) => {
  const data = await planService.addCatalogItem(req.params.sessionId, req.body, req.user._id);
  res.status(201).json({ success: true, data });
});

const deleteItem = catchAsync(async (req, res) => {
  const data = await planService.deleteCatalogItem(
    req.params.sessionId,
    req.params.itemId,
    req.user._id
  );
  res.json({ success: true, data });
});

const clear = catchAsync(async (req, res) => {
  const data = await planService.clearPlan(req.params.sessionId, req.user._id);
  res.json({ success: true, data });
});

const updateItem = catchAsync(async (req, res) => {
  const data = await planService.updateCatalogItem(
    req.params.sessionId,
    req.params.itemId,
    req.body,
    req.user._id
  );
  res.json({ success: true, data });
});

const listAssignments = catchAsync(async (req, res) => {
  const data = await planService.listAssignments(
    req.params.sessionId,
    {
      category: req.query.category,
      planItemId: req.query.planItemId,
      status: req.query.status,
    },
    req.user
  );
  res.json({ success: true, data });
});

const teacherTestScope = catchAsync(async (req, res) => {
  const data = await planService.getTeacherTestScope(req.params.sessionId, req.user);
  res.json({ success: true, data });
});

const createAssignment = catchAsync(async (req, res) => {
  const data = await planService.createAssignment(
    req.params.sessionId,
    req.body,
    req.user._id,
    req.user
  );
  res.status(201).json({ success: true, data });
});

const updateAssignment = catchAsync(async (req, res) => {
  const data = await planService.updateAssignment(
    req.params.sessionId,
    req.params.assignmentId,
    req.body,
    req.user._id,
    req.user
  );
  res.json({ success: true, data });
});

const upsertPapers = catchAsync(async (req, res) => {
  const data = await planService.upsertAssignmentPapers(
    req.params.sessionId,
    req.params.assignmentId,
    req.body.papers,
    req.user._id,
    req.user
  );
  res.json({ success: true, data });
});

const deleteAssignment = catchAsync(async (req, res) => {
  const data = await planService.deleteAssignment(
    req.params.sessionId,
    req.params.assignmentId,
    req.user
  );
  res.json({ success: true, data });
});

const publishAssignment = catchAsync(async (req, res) => {
  const data = await planService.publishAssignment(
    req.params.sessionId,
    req.params.assignmentId,
    req.user._id,
    req.user
  );
  res.json({ success: true, data });
});

/** Parents: drop papers dated before their child joined (new enrolments only). */
async function hideBeforeEnrolment(req, rows) {
  const { isParentRole, parentEnrolmentWindows, visibleFromFor } = require('../../utils/parentScope');
  if (!isParentRole(req)) return rows;
  const windows = await parentEnrolmentWindows(req);
  return (rows || []).filter((r) => {
    const from = visibleFromFor(windows, r.classId, r.sectionId);
    return !(from && r.examDate && new Date(r.examDate) < from);
  });
}

const dateSheet = catchAsync(async (req, res) => {
  const data = await planService.getPublishedDateSheet(req.params.sessionId, {
    classId: req.query.classId,
    sectionId: req.query.sectionId,
  });
  if (data && Array.isArray(data.rows)) data.rows = await hideBeforeEnrolment(req, data.rows);
  res.json({ success: true, data });
});

const dateSheetPdf = catchAsync(async (req, res) => {
  const dateSheetPdfService = require('../../services/academy/academyDateSheetPdfService');
  const buf = await dateSheetPdfService.renderDateSheetPdf(req.params.sessionId, {
    classId: req.query.classId,
    sectionId: req.query.sectionId,
    assignmentId: req.query.assignmentId,
    testName: req.query.testName,
    filterRows: (rows) => hideBeforeEnrolment(req, rows),
  });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `inline; filename="date-sheet-${req.params.sessionId}.pdf"`
  );
  res.send(buf);
});

module.exports = {
  getPlan,
  addItem,
  deleteItem,
  clear,
  updateItem,
  listAssignments,
  teacherTestScope,
  createAssignment,
  updateAssignment,
  upsertPapers,
  deleteAssignment,
  publishAssignment,
  dateSheet,
  dateSheetPdf,
};
