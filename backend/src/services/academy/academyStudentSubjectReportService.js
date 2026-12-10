/**
 * One student's marks per subject: every class test and every exam paper of that subject.
 * Used by the teacher phone app (My Classes → student) and its per-subject PDF download.
 */
const ApiError = require('../../utils/ApiError');
const AcademyStudent = require('../../models/academy/AcademyStudent');
const AcademySubject = require('../../models/academy/AcademySubject');
const AcademyAssessment = require('../../models/academy/AcademyAssessment');
const Result = require('../../models/Result');
// Registered here so populate() works even outside the full server (e.g. scripts).
require('../../models/academy/AcademyClass');
require('../../models/academy/AcademySection');
require('../../models/academy/AcademyClassTest');
require('../../models/Exam');
const { isEnrolledInSubject } = require('./studentEnrollment');
const { letterGrade } = require('../exam/examGrading');

const idOf = (ref) => String(ref?._id || ref || '');
const pctOf = (obtained, total) => (total > 0 ? Math.round((obtained / total) * 1000) / 10 : null);

/**
 * @param {string} studentId
 * @param {{ parentView?: boolean, onlySubjectIds?: string[] | null }} opts
 *   parentView hides marks not published yet; onlySubjectIds limits to those subjects (a teacher's own).
 */
async function getStudentSubjectReport(studentId, { parentView = false, onlySubjectIds = null } = {}) {
  const student = await AcademyStudent.findById(studentId)
    .populate('classId', 'className')
    .populate('sectionId', 'sectionName')
    .lean();
  if (!student) throw new ApiError(404, 'Student not found');

  const [classSubjects, tests, results] = await Promise.all([
    AcademySubject.find({ classId: idOf(student.classId), status: 'active' }).select('subjectName subjectCode').sort({ subjectName: 1 }).lean(),
    AcademyAssessment.find({ studentId: student._id })
      .populate('subjectId', 'subjectName subjectCode')
      .populate('classTestId', 'title seriesLabel examDate totalMarks resultsPublished')
      .sort({ examDate: 1 })
      .lean(),
    Result.find({ academyStudent: student._id })
      .populate('exam', 'title type startDate')
      .populate('subjectMarks.subject', 'subjectName subjectCode')
      .lean(),
  ]);

  const subjects = new Map();
  const ensure = (sub) => {
    const id = idOf(sub);
    if (!id) return null;
    if (!subjects.has(id)) {
      subjects.set(id, { subjectId: id, subjectName: sub?.subjectName || 'Subject', subjectCode: sub?.subjectCode || '', items: [] });
    }
    return subjects.get(id);
  };
  classSubjects.filter((s) => isEnrolledInSubject(student, s._id)).forEach(ensure);

  tests.forEach((a) => {
    const t = a.classTestId && typeof a.classTestId === 'object' ? a.classTestId : null;
    const published = !(t && t.resultsPublished === false);
    if (parentView && !published) return;
    const row = ensure(a.subjectId);
    if (!row) return;
    const total = Number(a.totalMarks ?? t?.totalMarks) || 0;
    const obtained = a.isAbsent ? 0 : Number(a.obtainedMarks) || 0;
    row.items.push({
      kind: 'test',
      title: t?.seriesLabel || t?.title || a.title || 'Test',
      date: a.examDate || t?.examDate || null,
      obtained,
      total,
      absent: Boolean(a.isAbsent),
      pct: a.isAbsent ? 0 : pctOf(obtained, total),
      published,
    });
  });

  results.forEach((r) => {
    if (parentView && !r.isPublished) return;
    (r.subjectMarks || []).forEach((sm) => {
      const row = ensure(sm.subject);
      if (!row) return;
      const total = Number(sm.total) || 0;
      const obtained = sm.absent ? 0 : Number(sm.obtained) || 0;
      row.items.push({
        kind: 'exam',
        title: r.exam?.title || 'Exam',
        date: r.exam?.startDate || r.createdAt || null,
        obtained,
        total,
        absent: Boolean(sm.absent),
        pct: sm.absent ? 0 : pctOf(obtained, total),
        published: Boolean(r.isPublished),
      });
    });
  });

  const allowed = onlySubjectIds ? new Set(onlySubjectIds.map(String)) : null;
  const list = [...subjects.values()].filter((s) => !allowed || allowed.has(s.subjectId)).map((s) => {
    s.items.sort((a, b) => new Date(a.date || 0) - new Date(b.date || 0));
    const obtained = s.items.reduce((n, i) => n + i.obtained, 0);
    const total = s.items.reduce((n, i) => n + i.total, 0);
    const pct = pctOf(obtained, total);
    return {
      ...s,
      tests: s.items.filter((i) => i.kind === 'test').length,
      exams: s.items.filter((i) => i.kind === 'exam').length,
      obtained,
      total,
      pct,
      grade: pct == null ? '' : letterGrade(pct),
    };
  });
  list.sort((a, b) => a.subjectName.localeCompare(b.subjectName));

  return {
    student: {
      _id: String(student._id),
      studentName: student.studentName,
      fatherName: student.fatherName || '',
      rollNumber: student.rollNumber || '',
      studentId: student.studentId || '',
      className: student.classId?.className || '',
      sectionName: student.sectionId?.sectionName || '',
    },
    subjects: list,
  };
}

/** PDF: one student, one subject — standard school report layout (same as the test reports). */
async function renderStudentSubjectReportPdf(studentId, subjectId, opts = {}) {
  const { renderSubjectProgressStudentPdf } = require('./academyMarksReportService');
  const data = await getStudentSubjectReport(studentId, opts);
  const subject = data.subjects.find((s) => s.subjectId === String(subjectId));
  if (!subject) throw new ApiError(404, 'This student has no such subject');
  const st = data.student;
  const buffer = await renderSubjectProgressStudentPdf({
    student: { studentName: st.studentName, fatherName: st.fatherName, studentId: st.studentId, rollNumber: st.rollNumber },
    programLabel: [st.className, st.sectionName].filter(Boolean).join(' - '),
    subjectName: subject.subjectName,
    items: subject.items,
  });
  return { buffer, filename: `${st.studentName} - ${subject.subjectName} report.pdf` };
}

/**
 * PDF: a whole class/section for one subject — one row per student, one column per test/exam
 * of that subject, then total, average % and grade. Landscape A4; columns are T1, T2… / E1…
 * with a legend underneath.
 */
async function renderClassSubjectReportPdf({ classId, sectionId, subjectId, includeUnpublished = true }) {
  const AcademyClassTest = require('../../models/academy/AcademyClassTest');
  const Exam = require('../../models/Exam');
  const AcademyClass = require('../../models/academy/AcademyClass');
  const AcademySection = require('../../models/academy/AcademySection');
  const { sortStudentsByRollAsc } = require('../../utils/academyStudentSort');

  const [cls, sec, subject] = await Promise.all([
    AcademyClass.findById(classId).select('className').lean(),
    sectionId ? AcademySection.findById(sectionId).select('sectionName').lean() : null,
    AcademySubject.findById(subjectId).select('subjectName').lean(),
  ]);
  if (!cls || !subject) throw new ApiError(404, 'Class or subject not found');

  const sq = { classId, status: { $in: ['active', 'pending_fee'] } };
  if (sectionId) sq.sectionId = sectionId;
  const students = sortStudentsByRollAsc(
    (await AcademyStudent.find(sq).select('studentId studentName rollNumber fatherName academicHistory isFullPackage selectedSubjects').lean())
      .filter((st) => isEnrolledInSubject(st, subjectId)),
  );
  const sectionMatch = sectionId ? { $or: [{ sectionId }, { sectionId: null }, { sectionId: { $exists: false } }] } : {};
  const tests = (await AcademyClassTest.find({ classId, subjectId, ...sectionMatch }).sort({ examDate: 1 }).lean())
    .filter((t) => includeUnpublished || t.resultsPublished !== false);
  const exams = (await Exam.find({ academyClass: classId, 'dateSheet.subject': subjectId, ...sectionMatch }).sort({ startDate: 1 }).lean());

  const studentIds = students.map((st) => st._id);
  const [marks, results] = await Promise.all([
    AcademyAssessment.find({ classTestId: { $in: tests.map((t) => t._id) }, studentId: { $in: studentIds } }).lean(),
    Result.find({ exam: { $in: exams.map((e) => e._id) }, academyStudent: { $in: studentIds } }).lean(),
  ]);
  const cell = new Map(); // `${colKey}:${studentId}` -> { obtained, total, absent }
  marks.forEach((a) => cell.set(`t${a.classTestId}:${a.studentId}`, { obtained: Number(a.obtainedMarks) || 0, total: Number(a.totalMarks) || 0, absent: Boolean(a.isAbsent) }));
  results.forEach((r) => {
    if (!includeUnpublished && !r.isPublished) return;
    const sm = (r.subjectMarks || []).find((x) => idOf(x.subject) === String(subjectId));
    if (sm) cell.set(`e${r.exam}:${r.academyStudent}`, { obtained: Number(sm.obtained) || 0, total: Number(sm.total) || 0, absent: Boolean(sm.absent) });
  });

  const cols = [
    ...tests.map((t, i) => ({ key: `t${t._id}`, code: `T${i + 1}`, name: t.seriesLabel || t.title || 'Test', date: t.examDate, total: Number(t.totalMarks) || 0 })),
    ...exams.map((e, i) => ({
      key: `e${e._id}`,
      code: `E${i + 1}`,
      name: e.title || 'Exam',
      date: (e.dateSheet || []).find((d) => idOf(d.subject) === String(subjectId))?.date || e.startDate,
      total: Number((e.dateSheet || []).find((d) => idOf(d.subject) === String(subjectId))?.totalMarks) || 0,
    })),
  ];

  if (!students.length) throw new ApiError(400, 'No students take this subject in this class');
  if (!cols.length) throw new ApiError(400, 'No tests or exams for this subject yet');
  const { renderSubjectProgressClassPdf } = require('./academyMarksReportService');
  const buffer = await renderSubjectProgressClassPdf({
    programLabel: [cls.className, sec?.sectionName].filter(Boolean).join(' - '),
    subjectName: subject.subjectName,
    tests: tests.length,
    exams: exams.length,
    columns: cols.map((c) => ({ id: c.key, name: `${c.code} · ${c.name}`, total: c.total, date: c.date })),
    rows: students.map((st) => ({
      student: st,
      cells: cols.map((c) => {
        const v = cell.get(`${c.key}:${st._id}`);
        return v
          ? { obtained: v.absent ? null : v.obtained, total: v.total || c.total, remarks: v.absent ? 'Absent' : '', isAbsent: v.absent }
          : { obtained: null, total: c.total, remarks: '', isAbsent: false };
      }),
    })),
  });
  const fileName = `${subject.subjectName} - Class ${cls.className}${sec ? ` ${sec.sectionName}` : ''} report.pdf`;
  return { buffer, filename: fileName };
}

module.exports = { getStudentSubjectReport, renderStudentSubjectReportPdf, renderClassSubjectReportPdf };
