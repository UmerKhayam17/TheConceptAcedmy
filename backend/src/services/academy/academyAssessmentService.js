const ApiError = require('../../utils/ApiError');
const AcademyAssessment = require('../../models/academy/AcademyAssessment');
const AcademyStudent = require('../../models/academy/AcademyStudent');
const AcademySubject = require('../../models/academy/AcademySubject');
const { hasAnySubjectEnrollment, isEnrolledInSubject } = require('./studentEnrollment');
const { sortStudentsByRollAsc } = require('../../utils/academyStudentSort');
const { dayBounds } = require('../../utils/schoolDay');
const parentNotify = require('../parentNotifyService');

async function assertStudent(id) {
  const student = await AcademyStudent.findById(id);
  if (!student) throw new ApiError(404, 'Student not found');
  return student;
}

/** True when the class test's marks are still waiting for an admin to publish them. */
async function isTestUnpublished(classTestRef) {
  const id = classTestRef && typeof classTestRef === 'object' ? classTestRef._id || classTestRef : classTestRef;
  if (!id) return false;
  const AcademyClassTest = require('../../models/academy/AcademyClassTest');
  const t = await AcademyClassTest.findById(id).select('resultsPublished').lean();
  return Boolean(t && t.resultsPublished === false);
}

/** Drop marks of tests whose results are not published yet (what parents may see). */
function onlyPublishedTestMarks(rows) {
  return (rows || []).filter((r) => !(r.classTestId && typeof r.classTestId === 'object' && r.classTestId.resultsPublished === false));
}

async function listByStudent(studentId) {
  await assertStudent(studentId);
  return AcademyAssessment.find({ studentId })
    .sort({ examDate: -1 })
    .populate('subjectId', 'subjectName subjectCode')
    .populate('createdBy', 'name email')
    .populate('recordedBy', 'name email')
    .populate({
      path: 'classTestId',
      // seriesLabel + occurrenceIndex let the parent app group subject tests ("Test 1") like admin.
      select: 'title seriesLabel occurrenceIndex createdBy teacherId resultsPublished',
      populate: [
        { path: 'createdBy', select: 'name email' },
        { path: 'teacherId', select: 'name email' },
      ],
    })
    .lean();
}

async function createAssessment(studentId, body, userId) {
  const student = await assertStudent(studentId);
  if (!hasAnySubjectEnrollment(student)) {
    throw new ApiError(400, 'Student is not enrolled in any subject');
  }
  if (body.subjectId) {
    const sub = await AcademySubject.findOne({ _id: body.subjectId, classId: student.classId });
    if (!sub) throw new ApiError(400, 'Subject not found for this class');
    if (!isEnrolledInSubject(student, body.subjectId)) {
      throw new ApiError(400, 'Student is not enrolled in this subject');
    }
  }
  if (body.obtainedMarks > body.totalMarks) {
    throw new ApiError(400, 'Obtained marks cannot exceed total marks');
  }
  const doc = await AcademyAssessment.create({
    studentId,
    classTestId: body.classTestId || undefined,
    subjectId: body.subjectId || undefined,
    title: body.title,
    assessmentType: body.assessmentType || 'weekly',
    examDate: body.examDate,
    totalMarks: body.totalMarks,
    obtainedMarks: body.obtainedMarks,
    isAbsent: Boolean(body.isAbsent),
    remarks: body.remarks || '',
    testPaperImage: body.testPaperImage || '',
    recordedBy: userId,
    createdBy: userId,
  });
  const saved = await AcademyAssessment.findById(doc._id)
    .populate('subjectId', 'subjectName subjectCode')
    .populate('createdBy', 'name email')
    .populate('recordedBy', 'name email')
    .populate({ path: 'classTestId', select: 'title createdBy teacherId', populate: [
      { path: 'createdBy', select: 'name email' },
      { path: 'teacherId', select: 'name email' },
    ] })
    .lean();
  // New marks only: later corrections to the same entry don't re-alert parents.
  // Test marks waiting for admin to publish are announced when the admin publishes them.
  if (!(saved.classTestId && (await isTestUnpublished(saved.classTestId)))) parentNotify.marksPosted([saved]);
  return saved;
}

async function updateAssessment(id, body, userId) {
  const existing = await AcademyAssessment.findById(id);
  if (!existing) throw new ApiError(404, 'Assessment not found');
  const obtained = body.obtainedMarks ?? existing.obtainedMarks;
  const total = body.totalMarks ?? existing.totalMarks;
  if (obtained > total) throw new ApiError(400, 'Obtained marks cannot exceed total marks');

  if (body.subjectId) {
    const student = await AcademyStudent.findById(existing.studentId);
    const sub = await AcademySubject.findOne({ _id: body.subjectId, classId: student?.classId });
    if (!sub) throw new ApiError(400, 'Subject not found for this class');
  }

  const updated = await AcademyAssessment.findByIdAndUpdate(
    id,
    {
      ...(body.classTestId !== undefined && { classTestId: body.classTestId || null }),
      ...(body.subjectId !== undefined && { subjectId: body.subjectId || null }),
      ...(body.title !== undefined && { title: body.title }),
      ...(body.assessmentType !== undefined && { assessmentType: body.assessmentType }),
      ...(body.examDate !== undefined && { examDate: body.examDate }),
      ...(body.totalMarks !== undefined && { totalMarks: body.totalMarks }),
      ...(body.obtainedMarks !== undefined && { obtainedMarks: body.obtainedMarks }),
      ...(body.isAbsent !== undefined && { isAbsent: Boolean(body.isAbsent) }),
      ...(body.remarks !== undefined && { remarks: body.remarks }),
      ...(body.testPaperImage !== undefined && { testPaperImage: body.testPaperImage || '' }),
      ...(userId && { recordedBy: userId }),
    },
    { new: true }
  )
    .populate('subjectId', 'subjectName subjectCode')
    .populate('createdBy', 'name email')
    .populate('recordedBy', 'name email')
    .populate({ path: 'classTestId', select: 'title createdBy teacherId', populate: [
      { path: 'createdBy', select: 'name email' },
      { path: 'teacherId', select: 'name email' },
    ] })
    .lean();
  return updated;
}

async function removeAssessment(id) {
  const doc = await AcademyAssessment.findByIdAndDelete(id);
  if (!doc) throw new ApiError(404, 'Assessment not found');
  return doc;
}

/** Day bounds in the academy timezone. YYYY-MM-DD is a calendar day; anything else is an instant. */
function dayRange(examDate) {
  const trimmed = String(examDate || '').trim();
  const day = /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : new Date(examDate);
  const { start, end } = dayBounds(day);
  return { start, end };
}

/** Class grid: students enrolled in subject + optional existing rows for same test session. */
async function getClassTestEntry({ classId, subjectId, title, assessmentType, examDate, sectionId }) {
  const subject = await AcademySubject.findOne({ _id: subjectId, classId, status: 'active' }).lean();
  if (!subject) throw new ApiError(404, 'Subject not found for this class');

  const studentQ = { classId, status: 'active' };
  if (sectionId) studentQ.sectionId = sectionId;

  const students = await AcademyStudent.find(studentQ)
    .select(
      'studentId studentName fatherName rollNumber isFullPackage selectedSubjects classId sectionId'
    )
    .lean();

  const enrolled = sortStudentsByRollAsc(
    students.filter((s) => isEnrolledInSubject(s, subjectId))
  );

  let existingByStudent = {};
  if (title && assessmentType && examDate) {
    const { start, end } = dayRange(examDate);
    const studentIds = enrolled.map((s) => s._id);
    const existing = await AcademyAssessment.find({
      studentId: { $in: studentIds },
      subjectId,
      title: title.trim(),
      assessmentType,
      examDate: { $gte: start, $lte: end },
    }).lean();
    existing.forEach((a) => {
      existingByStudent[String(a.studentId)] = a;
    });
  }

  return {
    subject,
    students: enrolled.map((student) => ({
      student: {
        _id: student._id,
        studentId: student.studentId,
        studentName: student.studentName,
        fatherName: student.fatherName,
      },
      assessment: existingByStudent[String(student._id)] || null,
    })),
  };
}

/** Save marks for many students for one test session (create or update per row). */
async function bulkSaveClassTest(body, userId) {
  const { classId, subjectId, title, assessmentType, examDate, totalMarks, entries } = body;
  const subject = await AcademySubject.findOne({ _id: subjectId, classId });
  if (!subject) throw new ApiError(400, 'Subject not found for this class');
  if (!Array.isArray(entries) || !entries.length) {
    throw new ApiError(400, 'No marks to save');
  }

  const { start, end } = dayRange(examDate);
  const saved = [];

  for (const row of entries) {
    if (row.obtainedMarks === '' || row.obtainedMarks == null) continue;
    const obtained = Number(row.obtainedMarks);
    if (Number.isNaN(obtained) || obtained < 0) continue;
    if (obtained > totalMarks) {
      throw new ApiError(400, `Obtained marks cannot exceed ${totalMarks} for student ${row.studentId}`);
    }

    const student = await AcademyStudent.findById(row.studentId);
    if (!student || String(student.classId) !== String(classId)) {
      throw new ApiError(400, 'Invalid student for this class');
    }
    if (!hasAnySubjectEnrollment(student)) {
      throw new ApiError(400, `${student.studentName} is not enrolled in any subject`);
    }
    if (!isEnrolledInSubject(student, subjectId)) {
      throw new ApiError(400, `${student.studentName} is not enrolled in this subject`);
    }

    const payload = {
      subjectId,
      title: title.trim(),
      assessmentType,
      examDate,
      totalMarks,
      obtainedMarks: obtained,
      remarks: row.remarks || '',
      recordedBy: userId,
    };

    if (row.assessmentId) {
      const updated = await updateAssessment(row.assessmentId, payload, userId);
      saved.push(updated);
      continue;
    }

    const dup = await AcademyAssessment.findOne({
      studentId: row.studentId,
      subjectId,
      title: title.trim(),
      assessmentType,
      examDate: { $gte: start, $lte: end },
    });
    if (dup) {
      const updated = await updateAssessment(dup._id, payload, userId);
      saved.push(updated);
    } else {
      const created = await createAssessment(row.studentId, payload, userId);
      saved.push(created);
    }
  }

  if (!saved.length) throw new ApiError(400, 'Enter at least one student mark');
  return { savedCount: saved.length, records: saved };
}

module.exports = {
  onlyPublishedTestMarks,
  listByStudent,
  createAssessment,
  updateAssessment,
  removeAssessment,
  getClassTestEntry,
  bulkSaveClassTest,
};
