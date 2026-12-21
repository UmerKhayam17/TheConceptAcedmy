const catchAsync = require('../../utils/catchAsync');
const ApiError = require('../../utils/ApiError');
const AcademyClassTest = require('../../models/academy/AcademyClassTest');
const { isTeacherRole } = require('../../services/academy/teacherTestScope');
const classTestService = require('../../services/academy/academyClassTestService');
const { renderAwardListPdf } = require('../../services/academy/academyAwardListService');
const {
  renderClassTestMarksReportPdf,
  renderToppersReport,
} = require('../../services/academy/academyMarksReportService');
const {
  isParentRole,
  parentEnrolmentWindows,
  visibleFromFor,
  linkedStudentsForParent,
  assertNotParent,
} = require('../../utils/parentScope');

function idStr(ref) {
  if (!ref) return '';
  return String(typeof ref === 'object' ? ref._id || ref : ref);
}

async function filterClassTestsForParent(req, rows) {
  if (!isParentRole(req)) return rows;
  const kids = await linkedStudentsForParent(req, { select: 'classId sectionId' });
  const windows = await parentEnrolmentWindows(req);
  const classIds = new Set(kids.map((s) => idStr(s.classId)).filter(Boolean));
  const sectionIds = new Set(kids.map((s) => idStr(s.sectionId)).filter(Boolean));
  return (rows || []).filter((row) => {
    if (row.resultsPublished === false) return false; // waiting for admin to publish
    const cid = idStr(row.classId);
    const sid = idStr(row.sectionId);
    if (!classIds.has(cid)) return false;
    if (sid && sectionIds.size && !sectionIds.has(sid)) return false;
    // New enrolments: hide tests held before the child joined.
    const from = visibleFromFor(windows, cid, sid);
    if (from && row.examDate && new Date(row.examDate) < from) return false;
    return true;
  });
}

const list = catchAsync(async (req, res) => {
  const data = await classTestService.listClassTests(
    {
      classId: req.query.classId,
      seriesId: req.query.seriesId,
      sessionId: req.query.sessionId,
    },
    req.user
  );
  res.json({ success: true, data: await filterClassTestsForParent(req, data) });
});

const create = catchAsync(async (req, res) => {
  assertNotParent(req, 'Parents cannot create class tests');
  const data = await classTestService.createClassTest(req.body, req.user._id, req.user);
  res.status(201).json({ success: true, data });
});

const getEntry = catchAsync(async (req, res) => {
  assertNotParent(req, 'Parents cannot open marks entry');
  const data = await classTestService.getClassTestMarksEntry(
    req.params.id,
    req.user,
    req.query.sessionId
  );
  res.json({ success: true, data });
});

const saveMarks = catchAsync(async (req, res) => {
  assertNotParent(req, 'Parents cannot save marks');
  const data = await classTestService.saveClassTestMarks(
    req.params.id,
    req.body.entries,
    req.user._id,
    req.user,
    req.body.sessionId || req.query.sessionId
  );
  res.status(201).json({ success: true, data });
});

const uploadTestPaper = catchAsync(async (req, res) => {
  assertNotParent(req, 'Parents cannot upload test papers');
  const data = await classTestService.uploadStudentTestPaper(
    req.params.id,
    req.params.studentId,
    req.file,
    req.user,
    req.query.sessionId
  );
  res.status(201).json({ success: true, data });
});

const remove = catchAsync(async (req, res) => {
  assertNotParent(req, 'Parents cannot delete class tests');
  const deleteSeries = req.query.series === 'true' || req.query.series === '1';
  const data = await classTestService.removeClassTest(
    req.params.id,
    { deleteSeries },
    req.user,
    req.query.sessionId
  );
  res.json({ success: true, data });
});

const awardListPdf = catchAsync(async (req, res) => {
  const buffer = await renderAwardListPdf(req.params.id, req.user, req.query.sessionId);
  const filename = `award-list-${req.params.id}.pdf`;
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
  res.send(buffer);
});

const marksReportPdf = catchAsync(async (req, res) => {
  if (isParentRole(req)) {
    const t = await AcademyClassTest.findById(req.params.id).select('resultsPublished').lean();
    if (t && t.resultsPublished === false) throw new ApiError(403, 'These results are not published yet');
  }
  const view = String(req.query.view || 'test').toLowerCase();
  const buffer = await renderClassTestMarksReportPdf(req.params.id, req.user, req.query.sessionId, {
    view,
    studentId: req.query.studentId ? String(req.query.studentId) : undefined,
    studentIds: req.query.studentIds ? String(req.query.studentIds) : undefined,
  });
  const filename = `marks-report-${view}-${req.params.id}.pdf`;
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
  res.send(buffer);
});

/** Toppers list (class + section-wise) for this test round. Staff only — it names other students. */
const toppersPdf = catchAsync(async (req, res) => {
  assertNotParent(req, 'Parents cannot open the toppers list');
  const buffer = await renderToppersReport('test', req.params.id, {
    format: req.query.format,
    positions: req.query.positions,
    sectionId: req.query.sectionId ? String(req.query.sectionId) : undefined,
    actor: req.user,
    sessionId: req.query.sessionId,
  });
  const excel = String(req.query.format || '').toLowerCase() === 'excel';
  res.setHeader('Content-Type', excel ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `${excel ? 'attachment' : 'inline'}; filename="toppers-test-${req.params.id}.${excel ? 'xlsx' : 'pdf'}"`
  );
  res.send(Buffer.from(buffer));
});

/** Admin only: make a class test's marks visible to parents and notify them. */
const publishResults = catchAsync(async (req, res) => {
  assertNotParent(req, 'Parents cannot publish results');
  if (isTeacherRole(req)) throw new ApiError(403, 'Only an admin can publish results');
  const data = await classTestService.publishClassTestResults(req.params.id, req.user._id, req.user, req.query.sessionId);
  res.json({ success: true, data });
});

/** Admin only: unapprove — parents stop seeing this test's marks. */
const unpublishResults = catchAsync(async (req, res) => {
  assertNotParent(req, 'Parents cannot change approvals');
  if (isTeacherRole(req)) throw new ApiError(403, 'Only an admin can unapprove results');
  const data = await classTestService.unpublishClassTestResults(req.params.id);
  res.json({ success: true, data });
});

module.exports = {
  publishResults,
  unpublishResults,
  list,
  create,
  getEntry,
  saveMarks,
  uploadTestPaper,
  remove,
  awardListPdf,
  marksReportPdf,
  toppersPdf,
};
