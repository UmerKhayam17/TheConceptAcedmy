/**
 * Marks-entry progress for tests and exams: per subject paper, how many students are
 * expected, how many have marks entered (including "absent"), and how many are left.
 *
 * "Expected" uses the same roster as the marks-entry pages: active students of the
 * class (+ section / discipline when the test or exam is scoped) who take the subject
 * (full package, or the subject is in their selected subjects).
 */
const mongoose = require('mongoose');
const AcademyStudent = require('../../models/academy/AcademyStudent');
const AcademyClassTest = require('../../models/academy/AcademyClassTest');
const AcademyAssessment = require('../../models/academy/AcademyAssessment');
const Exam = require('../../models/Exam');
const Result = require('../../models/Result');
const { isEnrolledInSubject } = require('../academy/studentEnrollment');

const idOf = (v) => (v && typeof v === 'object' && v._id ? String(v._id) : v ? String(v) : '');

/** Active students of the given classes, grouped by class id. */
async function rosterByClass(classIds) {
  const ids = [...new Set(classIds.filter(Boolean).map(String))];
  const byClass = new Map(ids.map((id) => [id, []]));
  if (!ids.length) return byClass;
  const students = await AcademyStudent.find({ classId: { $in: ids }, status: 'active' })
    .select('_id classId sectionId disciplineId isFullPackage selectedSubjects')
    .lean();
  students.forEach((s) => byClass.get(String(s.classId))?.push(s));
  return byClass;
}

/** Students expected to sit a paper of `subjectId` in the given class scope. */
function expectedStudents(byClass, { classId, sectionId, disciplineId, subjectId }) {
  return (byClass.get(String(classId)) || []).filter(
    (s) =>
      (!sectionId || String(s.sectionId || '') === String(sectionId)) &&
      (!disciplineId || String(s.disciplineId || '') === String(disciplineId)) &&
      (!subjectId || isEnrolledInSubject(s, subjectId))
  );
}

function summarize(expected, enteredIds, absentIds) {
  let entered = 0;
  let absent = 0;
  expected.forEach((s) => {
    const id = String(s._id);
    if (enteredIds.has(id)) entered += 1;
    if (absentIds.has(id)) absent += 1;
  });
  return { expected: expected.length, entered, absent, left: Math.max(0, expected.length - entered) };
}

/**
 * @param {Array} tests class-test docs (lean, populated or not)
 * @returns {Promise<Map<testId, {expected, entered, absent, left}>>}
 */
async function classTestProgress(tests, byClassIn) {
  const out = new Map();
  if (!tests.length) return out;
  const byClass = byClassIn || (await rosterByClass(tests.map((t) => idOf(t.classId))));
  const testIds = tests.map((t) => new mongoose.Types.ObjectId(idOf(t._id)));
  const marks = await AcademyAssessment.find({ classTestId: { $in: testIds } })
    .select('classTestId studentId isAbsent')
    .lean();
  const enteredByTest = new Map();
  const absentByTest = new Map();
  marks.forEach((m) => {
    const tid = String(m.classTestId);
    if (!enteredByTest.has(tid)) {
      enteredByTest.set(tid, new Set());
      absentByTest.set(tid, new Set());
    }
    enteredByTest.get(tid).add(String(m.studentId));
    if (m.isAbsent) absentByTest.get(tid).add(String(m.studentId));
  });
  tests.forEach((t) => {
    const tid = idOf(t._id);
    const expected = expectedStudents(byClass, {
      classId: idOf(t.classId),
      sectionId: idOf(t.sectionId),
      disciplineId: idOf(t.disciplineId),
      subjectId: idOf(t.subjectId),
    });
    out.set(tid, summarize(expected, enteredByTest.get(tid) || new Set(), absentByTest.get(tid) || new Set()));
  });
  return out;
}

/**
 * @param {Array<{examId, subjectIds: string[]}>} items
 * @returns {Promise<Map<examId, Map<subjectId, {expected, entered, absent, left}>>>}
 */
async function examProgress(items, byClassIn) {
  const out = new Map();
  const examIds = [...new Set(items.map((i) => i.examId).filter(Boolean))];
  if (!examIds.length) return out;
  const exams = await Exam.find({ _id: { $in: examIds } })
    .select('_id academyClass sectionId disciplineId')
    .lean();
  const byClass = byClassIn || (await rosterByClass(exams.map((e) => idOf(e.academyClass))));
  const results = await Result.find({ exam: { $in: examIds } })
    .select('exam academyStudent subjectMarks.subject subjectMarks.isAbsent')
    .lean();
  // exam → subject → { entered:Set, absent:Set }
  const marks = new Map();
  results.forEach((r) => {
    const eid = String(r.exam);
    if (!marks.has(eid)) marks.set(eid, new Map());
    (r.subjectMarks || []).forEach((sm) => {
      const sid = String(sm.subject);
      if (!marks.get(eid).has(sid)) marks.get(eid).set(sid, { entered: new Set(), absent: new Set() });
      const row = marks.get(eid).get(sid);
      row.entered.add(String(r.academyStudent));
      if (sm.isAbsent) row.absent.add(String(r.academyStudent));
    });
  });
  const examById = new Map(exams.map((e) => [String(e._id), e]));
  items.forEach(({ examId, subjectIds }) => {
    const exam = examById.get(String(examId));
    if (!exam) return;
    const perSubject = out.get(String(examId)) || new Map();
    subjectIds.forEach((sid) => {
      const expected = expectedStudents(byClass, {
        classId: idOf(exam.academyClass),
        sectionId: idOf(exam.sectionId),
        disciplineId: idOf(exam.disciplineId),
        subjectId: sid,
      });
      const m = marks.get(String(examId))?.get(String(sid));
      perSubject.set(String(sid), summarize(expected, m?.entered || new Set(), m?.absent || new Set()));
    });
    out.set(String(examId), perSubject);
  });
  return out;
}

/**
 * Adds `marksProgress` to every published paper of each assignment (mutates the lean rows).
 * Draft papers (no class test / exam yet) get `marksProgress: null`.
 */
async function attachAssignmentProgress(assignments) {
  if (!assignments.length) return assignments;
  const testIds = new Set();
  const examItems = [];
  assignments.forEach((a) => {
    if (a.category === 'exam' && a.examId) {
      examItems.push({ examId: idOf(a.examId), subjectIds: (a.papers || []).map((p) => idOf(p.subjectId)) });
    }
    (a.papers || []).forEach((p) => {
      if (a.category !== 'exam' && p.classTestId) testIds.add(idOf(p.classTestId));
    });
  });

  const tests = testIds.size
    ? await AcademyClassTest.find({ _id: { $in: [...testIds] } })
        .select('_id classId sectionId disciplineId subjectId')
        .lean()
    : [];
  const exams = examItems.length
    ? await Exam.find({ _id: { $in: examItems.map((i) => i.examId) } }).select('academyClass').lean()
    : [];
  const byClass = await rosterByClass([
    ...tests.map((t) => idOf(t.classId)),
    ...exams.map((e) => idOf(e.academyClass)),
  ]);
  const [testProg, examProg] = await Promise.all([
    classTestProgress(tests, byClass),
    examProgress(examItems, byClass),
  ]);

  assignments.forEach((a) => {
    (a.papers || []).forEach((p) => {
      if (a.category === 'exam') {
        p.marksProgress = a.examId ? examProg.get(idOf(a.examId))?.get(idOf(p.subjectId)) || null : null;
      } else {
        p.marksProgress = p.classTestId ? testProg.get(idOf(p.classTestId)) || null : null;
      }
    });
  });
  return assignments;
}

/** Adds `marksProgress` to each class test (mutates the lean rows). */
async function attachClassTestProgress(tests) {
  if (!tests.length) return tests;
  const prog = await classTestProgress(tests);
  tests.forEach((t) => {
    t.marksProgress = prog.get(idOf(t._id)) || null;
  });
  return tests;
}

module.exports = { attachAssignmentProgress, attachClassTestProgress, classTestProgress, examProgress };
