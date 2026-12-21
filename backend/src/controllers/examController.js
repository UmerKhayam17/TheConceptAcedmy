const catchAsync = require('../utils/catchAsync');
const ApiError = require('../utils/ApiError');
const Result = require('../models/Result');
const examService = require('../services/exam/examService');
const { renderResultCardPdf } = require('../services/pdfService');
const { renderExamAwardListPdf } = require('../services/academy/academyAwardListService');
const { renderExamMarksReportPdf, renderToppersReport } = require('../services/academy/academyMarksReportService');
const {
  roleNameOf,
  assertParentOwnsStudent,
  assertNotParent,
} = require('../utils/parentScope');

const createExam = catchAsync(async (req, res) => {
  const exam = await examService.createExam(req.body, req.user._id);
  res.status(201).json({ success: true, data: exam });
});

const listExams = catchAsync(async (req, res) => {
  // Parents use /results/student/:id — not the full exam catalog.
  assertNotParent(req, 'Parents cannot list all exams');
  const exams = await examService.listExams({ classId: req.query.classId });
  res.json({ success: true, data: exams });
});

const getExam = catchAsync(async (req, res) => {
  assertNotParent(req, 'Parents cannot open exam setup');
  const exam = await examService.getExamById(req.params.id);
  res.json({ success: true, data: exam });
});

const updateExam = catchAsync(async (req, res) => {
  const exam = await examService.updateExam(req.params.id, req.body);
  res.json({ success: true, data: exam });
});

const getExamStudents = catchAsync(async (req, res) => {
  assertNotParent(req, 'Parents cannot open exam student lists');
  const data = await examService.getExamStudents(req.params.id);
  res.json({ success: true, data });
});

const enterMarks = catchAsync(async (req, res) => {
  const teacherId = roleNameOf(req) === 'teacher' ? req.user._id : undefined;
  const saved = await examService.enterMarks(req.params.id, req.body.marks, req.user._id, { teacherId });
  res.json({ success: true, data: saved });
});

const uploadExamPaper = catchAsync(async (req, res) => {
  assertNotParent(req, 'Parents cannot upload exam papers');
  const data = await examService.uploadStudentExamPaper(
    req.params.id,
    req.params.studentId,
    req.params.subjectId,
    req.file,
    { teacherId: roleNameOf(req) === 'teacher' ? req.user._id : undefined },
  );
  res.status(201).json({ success: true, data });
});

const getExamResults = catchAsync(async (req, res) => {
  assertNotParent(req, 'Parents cannot open class-wide exam results');
  const results = await examService.getExamResults(req.params.id);
  res.json({ success: true, data: results });
});

const studentResults = catchAsync(async (req, res) => {
  const role = roleNameOf(req);
  if (role === 'parent') {
    await assertParentOwnsStudent(req, req.params.id);
  } else if (role === 'student') {
    const linked = req.user?.academyStudentId || req.user?.studentId;
    if (linked && String(linked) !== String(req.params.id)) {
      throw new ApiError(403, 'Access denied');
    }
  }
  const results = await examService.studentPublishedResults(req.params.id);
  res.json({ success: true, data: results });
});

const publishResult = catchAsync(async (req, res) => {
  const result = await examService.publishResult(req.params.id);
  res.json({ success: true, data: result });
});

const publishAll = catchAsync(async (req, res) => {
  const data = await examService.publishAllForExam(req.params.id);
  res.json({ success: true, data });
});

/** Approve / unapprove chosen subjects: { subjectIds: [], approve: true|false } */
const subjectApproval = catchAsync(async (req, res) => {
  const data = await examService.setExamSubjectApproval(
    req.params.id,
    req.body?.subjectIds,
    req.body?.approve !== false
  );
  res.json({ success: true, data });
});

/** Unapprove: hide this exam's results from parents again. */
const unpublishAll = catchAsync(async (req, res) => {
  const data = await examService.unpublishAllForExam(req.params.id);
  res.json({ success: true, data });
});

const awardListPdf = catchAsync(async (req, res) => {
  assertNotParent(req, 'Parents cannot download award lists');
  const subjectId = req.query.subjectId ? String(req.query.subjectId) : undefined;
  const buffer = await renderExamAwardListPdf(req.params.id, subjectId);
  const filename = subjectId
    ? `award-list-exam-${req.params.id}-${subjectId}.pdf`
    : `award-list-exam-${req.params.id}.pdf`;
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
  res.send(buffer);
});

const marksReportPdf = catchAsync(async (req, res) => {
  assertNotParent(req, 'Parents cannot download class marks reports');
  const view = String(req.query.view || 'exam').toLowerCase();
  const subjectId = req.query.subjectId ? String(req.query.subjectId) : undefined;
  const studentId = req.query.studentId ? String(req.query.studentId) : undefined;
  const sectionId = req.query.sectionId ? String(req.query.sectionId) : undefined;
  const buffer = await renderExamMarksReportPdf(req.params.id, { view, subjectId, studentId, sectionId });
  const filename = `marks-report-${view}-${req.params.id}.pdf`;
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
  res.send(buffer);
});

/** Toppers list (class + section-wise) for a term exam. Staff only — it names other students. */
const toppersPdf = catchAsync(async (req, res) => {
  assertNotParent(req, 'Parents cannot open the toppers list');
  const buffer = await renderToppersReport('exam', req.params.id, {
    format: req.query.format,
    positions: req.query.positions,
    sectionId: req.query.sectionId ? String(req.query.sectionId) : undefined,
  });
  const excel = String(req.query.format || '').toLowerCase() === 'excel';
  res.setHeader('Content-Type', excel ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `${excel ? 'attachment' : 'inline'}; filename="toppers-exam-${req.params.id}.${excel ? 'xlsx' : 'pdf'}"`
  );
  res.send(Buffer.from(buffer));
});

const resultPdf = catchAsync(async (req, res) => {
  const result = await Result.findById(req.params.id)
    .populate({
      path: 'exam',
      populate: [
        { path: 'academyClass', select: 'className' },
        { path: 'sectionId', select: 'sectionName' },
      ],
    })
    .populate({
      path: 'academyStudent',
      select: 'studentId studentName fatherName rollNumber phone classId sectionId',
      populate: [
        { path: 'classId', select: 'className' },
        { path: 'sectionId', select: 'sectionName' },
      ],
    })
    .populate('subjectMarks.subject', 'subjectName subjectCode');
  if (!result) throw new ApiError(404, 'Result not found');

  const role = roleNameOf(req);
  const studentId = result.academyStudent?._id || result.academyStudent;
  if (role === 'parent' && studentId) {
    await assertParentOwnsStudent(req, studentId);
    // Parents only get result cards the admin has published.
    if (!result.isPublished) throw new ApiError(403, 'This result is not published yet');
  } else if (role === 'student') {
    const linked = req.user?.academyStudentId || req.user?.studentId;
    if (linked && String(linked) !== String(studentId)) {
      throw new ApiError(403, 'Access denied');
    }
  }

  const buf = await renderResultCardPdf(result);
  const safeName = String(result.academyStudent?.studentId || result._id)
    .replace(/[^\w.-]+/g, '_')
    .slice(0, 40);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `inline; filename="result-card-${safeName}.pdf"`
  );
  res.send(buf);
});

module.exports = {
  createExam,
  listExams,
  getExam,
  updateExam,
  getExamStudents,
  enterMarks,
  uploadExamPaper,
  getExamResults,
  toppersPdf,
  studentResults,
  publishResult,
  publishAll,
  unpublishAll,
  subjectApproval,
  awardListPdf,
  marksReportPdf,
  resultPdf,
};
