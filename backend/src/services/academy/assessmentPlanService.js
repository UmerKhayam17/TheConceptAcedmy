const ApiError = require('../../utils/ApiError');
const Session = require('../../models/Session');
const SessionAssessmentPlan = require('../../models/SessionAssessmentPlan');
const AssessmentAssignment = require('../../models/AssessmentAssignment');
const AcademyClass = require('../../models/academy/AcademyClass');
const AcademySection = require('../../models/academy/AcademySection');
const AcademyStudent = require('../../models/academy/AcademyStudent');
const AcademyClassTest = require('../../models/academy/AcademyClassTest');
const AcademyAssessment = require('../../models/academy/AcademyAssessment');
const Exam = require('../../models/Exam');
const Result = require('../../models/Result');
const User = require('../../models/User');
const {
  assessmentTypeLabel,
  ASSESSMENT_TYPES,
} = require('../../config/assessmentTaxonomy');
const { assertSessionWritable } = require('../session/sessionGuard');
const { createNotificationForUser, emitModuleSync } = require('../realtime/realtimeService');
const {
  isTeacherRole,
  idStr,
  getTeacherScopeCombos,
  assignmentMatchesCombos,
  subjectIdsForClassSection,
  assertTeacherHasClassSection,
  assertTeacherCanAccessAssignment,
  resolveTeacherForCombo,
} = require('./teacherTestScope');

const AcademyDiscipline = require('../../models/academy/AcademyDiscipline');
const { getAllowedSubjects } = require('./academyEnrollmentSubjectService');

const ASSIGN_POPULATE = [
  { path: 'classId', select: 'className sessionId' },
  { path: 'sectionId', select: 'sectionName classId' },
  { path: 'disciplineId', select: 'name code classId' },
  { path: 'papers.subjectId', select: 'subjectName subjectCode classId' },
];

async function getSession(sessionId) {
  const session = await Session.findById(sessionId).select('name startDate endDate status isClosed isActive');
  if (!session) throw new ApiError(404, 'Session not found');
  return session;
}

async function getOrCreatePlan(sessionId) {
  const session = await getSession(sessionId);
  let plan = await SessionAssessmentPlan.findOne({ sessionId });
  if (!plan) {
    plan = await SessionAssessmentPlan.create({ sessionId, status: 'empty', items: [] });
  } else if (plan.status === 'draft' || plan.status === 'published') {
    // Migrate older plan statuses (class was mixed into catalog).
    plan.status = plan.items?.length ? 'ready' : 'empty';
    await plan.save();
  }
  return { plan, session };
}

function catalogSummary(plan, assignmentCounts = {}) {
  const items = plan.items || [];
  return {
    totalItems: items.length,
    testCount: items.filter((i) => i.category === 'test').length,
    examCount: items.filter((i) => i.category === 'exam').length,
    status: plan.status,
    assignmentCount: assignmentCounts.total || 0,
    publishedAssignmentCount: assignmentCounts.published || 0,
  };
}

async function countAssignments(sessionId) {
  const [total, published] = await Promise.all([
    AssessmentAssignment.countDocuments({ sessionId }),
    AssessmentAssignment.countDocuments({ sessionId, status: 'published' }),
  ]);
  return { total, published };
}

/** System Config: get catalog (tests/exams names only). */
async function getPlan(sessionId) {
  const { plan, session } = await getOrCreatePlan(sessionId);
  const counts = await countAssignments(sessionId);
  const items = (plan.items || []).map((item) => ({
    ...item.toObject(),
    assignmentCount: undefined,
  }));

  const byItem = await AssessmentAssignment.aggregate([
    { $match: { sessionId: plan.sessionId } },
    { $group: { _id: '$planItemId', count: { $sum: 1 }, published: { $sum: { $cond: [{ $eq: ['$status', 'published'] }, 1, 0] } } } },
  ]);
  const countMap = Object.fromEntries(byItem.map((r) => [String(r._id), r]));

  return {
    plan: {
      ...plan.toObject(),
      items: items.map((it) => ({
        ...it,
        assignmentCount: countMap[String(it._id)]?.count || 0,
        publishedCount: countMap[String(it._id)]?.published || 0,
      })),
    },
    session,
    summary: catalogSummary(plan, counts),
  };
}

function assertCatalogName(name) {
  const trimmed = String(name || '').trim();
  if (!trimmed) throw new ApiError(400, 'Name is required');
  if (trimmed.length > 120) throw new ApiError(400, 'Name must be 120 characters or fewer');
  return trimmed;
}

function assertUniqueName(plan, name, category, excludeId) {
  const clash = (plan.items || []).some(
    (item) =>
      String(item._id) !== String(excludeId || '') &&
      item.category === category &&
      item.name.trim().toLowerCase() === name.toLowerCase()
  );
  if (clash) throw new ApiError(400, `A ${category} named "${name}" already exists`);
}

/** System Config: add one test or exam the admin named. */
async function addCatalogItem(sessionId, body, userId) {
  await assertSessionWritable(sessionId);
  const { plan } = await getOrCreatePlan(sessionId);

  const assessmentType = body.assessmentType;
  if (!ASSESSMENT_TYPES[assessmentType]) {
    throw new ApiError(400, `Invalid assessment type: ${assessmentType}`);
  }
  const category = ASSESSMENT_TYPES[assessmentType].category;
  const name = assertCatalogName(body.name);
  assertUniqueName(plan, name, category);

  plan.items.push({ category, name, assessmentType });
  plan.status = 'ready';
  if (!plan.createdBy) plan.createdBy = userId;
  plan.updatedBy = userId;
  await plan.save();

  emitModuleSync('exam', 'assessment-plan', 'item-added', { sessionId: String(sessionId) });
  return getPlan(sessionId);
}

async function deleteCatalogItem(sessionId, itemId, userId) {
  await assertSessionWritable(sessionId);
  const { plan } = await getOrCreatePlan(sessionId);
  const item = plan.items.id(itemId);
  if (!item) throw new ApiError(404, 'Catalog item not found');

  const assigned = await AssessmentAssignment.countDocuments({ sessionId, planItemId: itemId });
  if (assigned) {
    throw new ApiError(400, 'Remove class assignments for this item before deleting it');
  }

  item.deleteOne();
  if (!plan.items.length) plan.status = 'empty';
  plan.updatedBy = userId;
  await plan.save();

  emitModuleSync('exam', 'assessment-plan', 'item-removed', { sessionId: String(sessionId) });
  return getPlan(sessionId);
}

async function clearPlan(sessionId, userId) {
  await assertSessionWritable(sessionId);
  const { plan } = await getOrCreatePlan(sessionId);

  const published = await AssessmentAssignment.countDocuments({ sessionId, status: 'published' });
  if (published) {
    throw new ApiError(400, 'Cannot clear catalog while published class assignments exist');
  }

  await AssessmentAssignment.deleteMany({ sessionId, status: 'draft' });
  plan.items = [];
  plan.status = 'empty';
  plan.updatedBy = userId;
  await plan.save();

  emitModuleSync('exam', 'assessment-plan', 'cleared', { sessionId: String(sessionId) });
  return getPlan(sessionId);
}

async function updateCatalogItem(sessionId, itemId, body, userId) {
  await assertSessionWritable(sessionId);
  const { plan } = await getOrCreatePlan(sessionId);
  const item = plan.items.id(itemId);
  if (!item) throw new ApiError(404, 'Catalog item not found');

  if (body.name !== undefined) item.name = assertCatalogName(body.name);
  if (body.assessmentType !== undefined) {
    if (!ASSESSMENT_TYPES[body.assessmentType]) {
      throw new ApiError(400, `Invalid assessment type: ${body.assessmentType}`);
    }
    item.assessmentType = body.assessmentType;
    item.category = ASSESSMENT_TYPES[body.assessmentType].category;
  }
  if (!item.name) throw new ApiError(400, 'Name is required');
  assertUniqueName(plan, item.name, item.category, item._id);

  plan.updatedBy = userId;
  await plan.save();

  // Keep denormalized fields in draft assignments in sync
  await AssessmentAssignment.updateMany(
    { sessionId, planItemId: itemId, status: 'draft' },
    {
      $set: {
        name: item.name,
        assessmentType: item.assessmentType,
        category: item.category,
        updatedBy: userId,
      },
    }
  );

  return getPlan(sessionId);
}

function paperReady(p) {
  return p.totalMarks >= 1 && p.examDate;
}

function assignmentReady(a) {
  return Boolean(a.classId) && (a.papers || []).some(paperReady);
}

async function findDuplicateAssignment(planItemId, classId, sectionId, disciplineId, excludeId) {
  const q = { planItemId, classId };
  const and = [];
  if (sectionId) q.sectionId = sectionId;
  else and.push({ $or: [{ sectionId: null }, { sectionId: { $exists: false } }] });
  if (disciplineId) q.disciplineId = disciplineId;
  else and.push({ $or: [{ disciplineId: null }, { disciplineId: { $exists: false } }] });
  if (and.length) q.$and = and;
  if (excludeId) q._id = { $ne: excludeId };
  return AssessmentAssignment.findOne(q);
}

async function resolveDisciplineId(classId, disciplineId) {
  if (!disciplineId) return undefined;
  const doc = await AcademyDiscipline.findById(disciplineId);
  if (!doc) throw new ApiError(404, 'Discipline not found');
  if (String(doc.classId) !== String(classId)) {
    throw new ApiError(400, 'Discipline does not belong to this class');
  }
  if (doc.status !== 'active') throw new ApiError(400, 'Discipline is not active');
  return doc._id;
}

/** Assessments module: list assignments (optionally by category / plan item). */
async function listAssignments(sessionId, { category, planItemId, status } = {}, actor) {
  await getSession(sessionId);
  const q = { sessionId };
  if (category) q.category = category;
  if (planItemId) q.planItemId = planItemId;
  if (status) q.status = status;

  let rows = await AssessmentAssignment.find(q)
    .populate(ASSIGN_POPULATE)
    .sort({ name: 1, createdAt: 1 })
    .lean();

  if (isTeacherRole(actor)) {
    const combos = await getTeacherScopeCombos(actor._id, sessionId);
    // Tests and exams of the teacher's own classes; the app shows only their own subject papers,
    // and exam / test marks saving is limited to their subjects on the server.
    rows = rows.filter((a) => assignmentMatchesCombos(a, combos));
  }

  await require('../exam/marksProgressService').attachAssignmentProgress(rows);
  await attachResultsApproval(rows);

  const { plan } = await getOrCreatePlan(sessionId);
  return {
    plan: { _id: plan._id, status: plan.status, items: plan.items },
    assignments: rows,
  };
}

async function getTeacherTestScope(sessionId, actor) {
  await getSession(sessionId);
  if (!isTeacherRole(actor)) {
    throw new ApiError(403, 'Teacher scope is only available to teachers');
  }
  const combos = await getTeacherScopeCombos(actor._id, sessionId);
  const TeacherAssignment = require('../../models/timetable/TeacherAssignment');
  const rows = await TeacherAssignment.find({
    teacher: actor._id,
    session: sessionId,
    isActive: true,
  })
    .populate('class', 'className')
    .populate('section', 'sectionName')
    .populate('subject', 'subjectName subjectCode')
    .sort({ priority: 1 })
    .lean();

  return {
    combos,
    assignments: rows.map((r) => ({
      _id: String(r._id),
      classId: String(r.class?._id || r.class),
      className: r.class?.className || '',
      sectionId: String(r.section?._id || r.section),
      sectionName: r.section?.sectionName || '',
      subjectId: String(r.subject?._id || r.subject),
      subjectName: r.subject?.subjectName || '',
      subjectCode: r.subject?.subjectCode || '',
    })),
  };
}

/** Assign catalog test/exam to a class (+ optional section). Same item → many classes. */
async function createAssignment(sessionId, body, userId, actor) {
  await assertSessionWritable(sessionId);
  const { plan, session } = await getOrCreatePlan(sessionId);
  if (plan.status !== 'ready' || !plan.items?.length) {
    throw new ApiError(400, 'Initialize the assessment catalog in System Config first');
  }

  const item = plan.items.id(body.planItemId);
  if (!item) throw new ApiError(404, 'Catalog test/exam not found');

  if (isTeacherRole(actor)) {
    if (item.category !== 'test') {
      throw new ApiError(403, 'Teachers can only assign catalog tests, not formal exams');
    }
  }

  if (!body.classId) throw new ApiError(400, 'Class is required');
  // Every test / exam belongs to one section, so teachers only see their own students.
  if (!body.sectionId) throw new ApiError(400, 'Select at least one section');
  const cls = await AcademyClass.findOne({ _id: body.classId, sessionId });
  if (!cls) throw new ApiError(400, 'Class not found in this session');

  let sectionId;
  if (body.sectionId) {
    const sec = await AcademySection.findOne({ _id: body.sectionId, classId: body.classId });
    if (!sec) throw new ApiError(400, 'Section not found for this class');
    sectionId = body.sectionId;
  }

  const disciplineId = await resolveDisciplineId(body.classId, body.disciplineId);

  if (isTeacherRole(actor)) {
    await assertTeacherHasClassSection(actor._id, {
      classId: body.classId,
      sectionId,
      sessionId,
    });
  }

  const dup = await findDuplicateAssignment(item._id, body.classId, sectionId, disciplineId);
  if (dup) {
    // Teachers join the shared catalog assignment for this class/section/discipline.
    if (isTeacherRole(actor)) {
      await assertTeacherCanAccessAssignment(actor._id, dup, sessionId);
      const populated = await AssessmentAssignment.findById(dup._id).populate(ASSIGN_POPULATE);
      return { assignment: populated, session, reused: true };
    }
    const scope = [
      sectionId ? 'section' : null,
      disciplineId ? 'discipline' : null,
    ]
      .filter(Boolean)
      .join('/');
    throw new ApiError(
      409,
      `${item.name} is already assigned to this class${scope ? `/${scope}` : ''}`
    );
  }

  const doc = await AssessmentAssignment.create({
    sessionId,
    planId: plan._id,
    planItemId: item._id,
    category: item.category,
    name: item.name,
    assessmentType: item.assessmentType,
    classId: body.classId,
    sectionId: sectionId || undefined,
    disciplineId: disciplineId || undefined,
    papers: [],
    status: 'draft',
    createdBy: userId,
    updatedBy: userId,
  });

  const populated = await AssessmentAssignment.findById(doc._id).populate(ASSIGN_POPULATE);
  emitModuleSync('exam', 'assessment-assignment', 'created', { sessionId: String(sessionId) });
  return { assignment: populated, session };
}

async function updateAssignment(sessionId, assignmentId, body, userId, actor) {
  await assertSessionWritable(sessionId);
  const doc = await AssessmentAssignment.findOne({ _id: assignmentId, sessionId });
  if (!doc) throw new ApiError(404, 'Assignment not found');
  if (doc.status === 'published') throw new ApiError(400, 'Published assignments are locked');

  if (isTeacherRole(actor)) {
    await assertTeacherCanAccessAssignment(actor._id, doc, sessionId);
    if (doc.category !== 'test') {
      throw new ApiError(403, 'Teachers cannot modify exam assignments');
    }
  }

  if (body.classId !== undefined) {
    if (isTeacherRole(actor)) {
      throw new ApiError(403, 'Teachers cannot change class on an assignment');
    }
    const cls = await AcademyClass.findOne({ _id: body.classId, sessionId });
    if (!cls) throw new ApiError(400, 'Class not found in this session');
    const classChanged = String(doc.classId) !== String(body.classId);
    doc.classId = body.classId;
    if (classChanged) {
      doc.sectionId = undefined;
      doc.disciplineId = undefined;
      doc.papers = [];
    }
  }

  if (body.sectionId !== undefined) {
    if (!body.sectionId) {
      throw new ApiError(400, 'Section is required');
    } else {
      const sec = await AcademySection.findOne({ _id: body.sectionId, classId: doc.classId });
      if (!sec) throw new ApiError(400, 'Section not found for this class');
      if (isTeacherRole(actor)) {
        await assertTeacherHasClassSection(actor._id, {
          classId: doc.classId,
          sectionId: body.sectionId,
          sessionId,
        });
      }
      doc.sectionId = body.sectionId;
    }
  }

  if (body.disciplineId !== undefined) {
    if (isTeacherRole(actor)) {
      throw new ApiError(403, 'Teachers cannot change discipline on an assignment');
    }
    const prevDiscipline = String(doc.disciplineId || '');
    if (!body.disciplineId) {
      doc.disciplineId = undefined;
    } else {
      doc.disciplineId = await resolveDisciplineId(doc.classId, body.disciplineId);
    }
    if (String(doc.disciplineId || '') !== prevDiscipline) {
      doc.papers = [];
    }
  }

  const dup = await findDuplicateAssignment(
    doc.planItemId,
    doc.classId,
    doc.sectionId,
    doc.disciplineId,
    doc._id
  );
  if (dup) {
    throw new ApiError(409, `${doc.name} is already assigned to this class/section/discipline`);
  }

  doc.updatedBy = userId;
  await doc.save();
  const populated = await AssessmentAssignment.findById(doc._id).populate(ASSIGN_POPULATE);
  return { assignment: populated };
}

/** YYYY-MM-DD in Pakistan time (test dates are picked as calendar days). */
function pkDay(d) {
  return new Date(new Date(d).getTime() + 5 * 3600e3).toISOString().slice(0, 10);
}

function parsePaperRow(row, allowedSubjectIds, sessionRange) {
  if (!row.subjectId || !allowedSubjectIds.has(String(row.subjectId))) {
    return { skip: true };
  }
  const totalMarks = row.totalMarks != null && row.totalMarks !== '' ? Number(row.totalMarks) : undefined;
  const examDate = row.examDate ? new Date(row.examDate) : undefined;
  const syllabus = row.syllabus != null ? String(row.syllabus).trim() : '';

  if (!totalMarks && !examDate && !syllabus) return { clear: true, subjectId: row.subjectId };
  if (!totalMarks || totalMarks < 1) throw new ApiError(400, 'Total marks required for each included subject');
  if (!examDate || Number.isNaN(examDate.getTime())) {
    throw new ApiError(400, 'Test date required for each included subject');
  }
  // Catch wrong-year typos (e.g. 2026 instead of 2027): the date must fall inside the session.
  if (sessionRange?.start && sessionRange?.end) {
    const day = pkDay(examDate);
    if (day < sessionRange.start || day > sessionRange.end) {
      throw new ApiError(
        400,
        `Test date ${day} is outside the session (${sessionRange.start} to ${sessionRange.end}). Please check the year.`
      );
    }
  }
  return { subjectId: row.subjectId, totalMarks, examDate, syllabus };
}

async function createClassTestFromPaper(doc, paper, userId) {
  const teacherId =
    (await resolveTeacherForCombo({
      sessionId: doc.sessionId,
      classId: doc.classId,
      sectionId: doc.sectionId,
      subjectId: paper.subjectId,
    })) || userId;

  return AcademyClassTest.create({
    resultsPublished: false,
    classId: doc.classId,
    sectionId: doc.sectionId || undefined,
    disciplineId: doc.disciplineId || undefined,
    subjectId: paper.subjectId,
    title: `${doc.name} — ${assessmentTypeLabel(doc.assessmentType)}`,
    seriesLabel: doc.name,
    assessmentType: doc.assessmentType,
    examDate: paper.examDate,
    testTime: '09:00',
    totalMarks: paper.totalMarks,
    syllabus: paper.syllabus || '',
    status: 'open',
    recurrence: 'once',
    planId: doc.planId,
    planItemId: doc.planItemId,
    assignmentId: doc._id,
    teacherId,
    createdBy: userId,
  });
}

async function syncClassTestFromPaper(classTestId, paper) {
  if (!classTestId) return;
  await AcademyClassTest.findByIdAndUpdate(classTestId, {
    $set: {
      examDate: paper.examDate,
      totalMarks: paper.totalMarks,
      syllabus: paper.syllabus || '',
    },
  });
}

async function upsertAssignmentPapers(sessionId, assignmentId, papersInput, userId, actor) {
  await assertSessionWritable(sessionId);
  const doc = await AssessmentAssignment.findOne({ _id: assignmentId, sessionId });
  if (!doc) throw new ApiError(404, 'Assignment not found');

  const teacher = isTeacherRole(actor);
  let teacherSubjectIds = null;
  if (teacher) {
    if (doc.category !== 'test') {
      throw new ApiError(403, 'Teachers cannot edit exam papers');
    }
    const combos = await assertTeacherCanAccessAssignment(actor._id, doc, sessionId);
    teacherSubjectIds = subjectIdsForClassSection(combos, doc.classId, doc.sectionId);
    if (!teacherSubjectIds.size) {
      throw new ApiError(403, 'You have no subjects assigned for this class/section');
    }
  }

  const subjects = await getAllowedSubjects(
    doc.classId,
    doc.sectionId || undefined,
    'active',
    doc.disciplineId || undefined
  );
  const classAllowed = new Set(subjects.map((s) => String(s._id)));
  if (!Array.isArray(papersInput)) throw new ApiError(400, 'papers must be an array');
  const sessionDoc = await Session.findById(sessionId).select('startDate endDate').lean();
  const sessionRange =
    sessionDoc?.startDate && sessionDoc?.endDate
      ? { start: pkDay(sessionDoc.startDate), end: pkDay(sessionDoc.endDate) }
      : null;

  const existingBySubject = new Map(
    (doc.papers || []).map((p) => [String(p.subjectId), p])
  );

  const published = doc.status === 'published';
  // Draft admin: replace full paper list. Published (or any teacher edit): merge so missed
  // subjects can be filled later and existing class tests stay linked.
  const mergeMode = published || teacher;

  if (mergeMode) {
    for (const row of papersInput) {
      const sid = String(row.subjectId || '');
      if (!sid) continue;
      if (teacherSubjectIds && !teacherSubjectIds.has(sid)) {
        throw new ApiError(403, 'You are not assigned to this subject/class combination');
      }
      const parsed = parsePaperRow(row, classAllowed, sessionRange);
      if (parsed.skip) throw new ApiError(400, 'Invalid subject for this class');
      const prev = existingBySubject.get(sid);
      if (parsed.clear) {
        if (prev?.classTestId) {
          throw new ApiError(400, 'Cannot remove a subject that already has a published class test');
        }
        if (published && doc.category === 'exam' && doc.examId && prev) {
          const hasMarks = await Result.exists({ exam: doc.examId, 'subjectMarks.subject': prev.subjectId });
          if (hasMarks) throw new ApiError(400, 'Cannot remove a subject that already has exam marks');
        }
        existingBySubject.delete(sid);
        continue;
      }
      const nextPaper = {
        subjectId: parsed.subjectId,
        totalMarks: parsed.totalMarks,
        examDate: parsed.examDate,
        syllabus: parsed.syllabus,
        classTestId: prev?.classTestId,
      };
      if (published && doc.category === 'test' && !nextPaper.classTestId && paperReady(nextPaper)) {
        const created = await createClassTestFromPaper(doc, nextPaper, userId);
        nextPaper.classTestId = created._id;
        emitModuleSync('exam', 'class-test', 'created', { sessionId: String(sessionId) });
      } else if (nextPaper.classTestId) {
        await syncClassTestFromPaper(nextPaper.classTestId, nextPaper);
      }
      existingBySubject.set(sid, nextPaper);
    }
    doc.papers = [...existingBySubject.values()];
  } else {
    const next = [];
    for (const row of papersInput) {
      const parsed = parsePaperRow(row, classAllowed, sessionRange);
      if (parsed.skip) throw new ApiError(400, 'Invalid subject for this class');
      if (parsed.clear) continue;
      const prev = existingBySubject.get(String(parsed.subjectId));
      next.push({
        subjectId: parsed.subjectId,
        totalMarks: parsed.totalMarks,
        examDate: parsed.examDate,
        syllabus: parsed.syllabus,
        classTestId: prev?.classTestId,
      });
    }
    doc.papers = next;
  }

  doc.updatedBy = userId;
  await doc.save();

  if (published && doc.category === 'exam') await syncExamDateSheetFromAssignment(doc);

  // No separate Publish step: once a subject has marks and a date, the test / exam goes live
  // (teachers can enter marks; parents get the schedule notification).
  if (doc.status === 'draft' && assignmentReady(doc)) {
    return publishAssignment(sessionId, doc._id, userId, actor, { auto: true });
  }

  const populated = await AssessmentAssignment.findById(doc._id).populate(ASSIGN_POPULATE);
  return { assignment: populated };
}

/** Keep a published exam's date sheet in step with its assignment papers (dates / marks / syllabus). */
async function syncExamDateSheetFromAssignment(doc) {
  if (!doc.examId) return;
  const exam = await Exam.findById(doc.examId);
  if (!exam) return;
  const ready = (doc.papers || []).filter(paperReady);
  if (!ready.length) return;
  const prevBySubject = new Map((exam.dateSheet || []).map((e) => [String(e.subject), e]));
  exam.dateSheet = ready.map((p) => {
    const prev = prevBySubject.get(String(p.subjectId));
    return {
      subject: p.subjectId,
      date: p.examDate,
      startTime: prev?.startTime || '09:00',
      endTime: prev?.endTime || '12:00',
      totalMarks: p.totalMarks,
      syllabus: p.syllabus || '',
    };
  });
  const dates = ready.map((p) => new Date(p.examDate).getTime());
  exam.startDate = new Date(Math.min(...dates));
  exam.endDate = new Date(Math.max(...dates));
  await exam.save();
  emitModuleSync('exam', 'exam', 'updated', { sessionId: String(doc.sessionId) });
}

async function deleteAssignment(sessionId, assignmentId, actor) {
  await assertSessionWritable(sessionId);
  const doc = await AssessmentAssignment.findOne({ _id: assignmentId, sessionId });
  if (!doc) throw new ApiError(404, 'Assignment not found');
  if (isTeacherRole(actor)) {
    await assertTeacherCanAccessAssignment(actor._id, doc, sessionId);
    if (doc.category !== 'test') {
      throw new ApiError(403, 'Teachers cannot delete exam assignments');
    }
  }

  // Cascade: remove live class tests / exams created when this assignment was published
  const paperTestIds = (doc.papers || [])
    .map((p) => p.classTestId)
    .filter(Boolean);
  const linkedTests = await AcademyClassTest.find({
    $or: [
      { assignmentId: doc._id },
      ...(paperTestIds.length ? [{ _id: { $in: paperTestIds } }] : []),
    ],
  })
    .select('_id')
    .lean();
  const testIds = linkedTests.map((t) => t._id);
  if (testIds.length) {
    await AcademyAssessment.deleteMany({ classTestId: { $in: testIds } });
    await AcademyClassTest.deleteMany({ _id: { $in: testIds } });
  }

  const examId = doc.examId;
  if (examId) {
    await Result.deleteMany({ exam: examId });
    await Exam.findByIdAndDelete(examId);
  }

  await doc.deleteOne();
  emitModuleSync('exam', 'assessment-assignment', 'deleted', { sessionId: String(sessionId) });
  emitModuleSync('exam', 'class-test', 'deleted', { sessionId: String(sessionId) });
  return { ok: true };
}

/** Publish one class assignment → live class tests / exam + parent notify. */
async function publishAssignment(sessionId, assignmentId, userId, actor, { auto = false } = {}) {
  await assertSessionWritable(sessionId);
  const session = await getSession(sessionId);
  const doc = await AssessmentAssignment.findOne({ _id: assignmentId, sessionId });
  if (!doc) throw new ApiError(404, 'Assignment not found');
  if (doc.status === 'published') throw new ApiError(400, 'Already published');
  if (!assignmentReady(doc)) {
    throw new ApiError(400, 'Add at least one subject with marks and date before publishing');
  }

  // Auto-publish (after saving marks + dates) also runs for a teacher's own test.
  if (!auto && isTeacherRole(actor)) {
    throw new ApiError(403, 'Only an admin can publish tests and exams');
  }
  const readyPapers = doc.papers.filter(paperReady);
  let testsCreated = 0;
  let examsCreated = 0;

  if (doc.category === 'test') {
    for (const paper of readyPapers) {
      if (paper.classTestId) continue;
      const created = await createClassTestFromPaper(doc, paper, userId);
      paper.classTestId = created._id;
      testsCreated += 1;
    }
  } else {
    const dates = readyPapers.map((p) => new Date(p.examDate).getTime());
    const startDate = new Date(Math.min(...dates));
    const endDate = new Date(Math.max(...dates));
    const exam = await Exam.create({
      title: doc.name,
      type: assessmentTypeLabel(doc.assessmentType),
      academyClass: doc.classId,
      sectionId: doc.sectionId || undefined,
      disciplineId: doc.disciplineId || undefined,
      sessionId: session._id,
      sessionLabel: session.name,
      startDate,
      endDate,
      dateSheet: readyPapers.map((p) => ({
        subject: p.subjectId,
        date: p.examDate,
        startTime: '09:00',
        endTime: '12:00',
        totalMarks: p.totalMarks,
        syllabus: p.syllabus || '',
      })),
      status: 'scheduled',
      planId: doc.planId,
      planItemId: doc.planItemId,
      assignmentId: doc._id,
      createdBy: userId,
    });
    doc.examId = exam._id;
    examsCreated = 1;
  }

  doc.status = 'published';
  doc.publishedAt = new Date();
  doc.updatedBy = userId;
  await doc.save();

  await notifyParentsForAssignment(session, doc);

  emitModuleSync('exam', 'assessment-assignment', 'published', { sessionId: String(sessionId) });
  emitModuleSync('exam', 'class-test', 'created', { sessionId: String(sessionId) });

  const populated = await AssessmentAssignment.findById(doc._id).populate(ASSIGN_POPULATE);
  return {
    assignment: populated,
    published: { testsCreated, examsCreated },
  };
}

async function notifyParentsForAssignment(session, assignment) {
  try {
    const q = { classId: assignment.classId, status: 'active' };
    if (assignment.sectionId) q.sectionId = assignment.sectionId;
    if (assignment.disciplineId) q.disciplineId = assignment.disciplineId;
    const students = await AcademyStudent.find(q).select('guardianEmail');
    const emails = [
      ...new Set(students.map((s) => String(s.guardianEmail || '').trim().toLowerCase()).filter(Boolean)),
    ];
    if (!emails.length) return;

    const parents = await User.find({ email: { $in: emails }, isActive: true }).select('_id');
    const title = `${assignment.name} scheduled — ${session.name}`;
    const body = `Date sheet and syllabus are available in the parent portal.`;

    await Promise.all(
      parents.map((p) =>
        createNotificationForUser(p._id, {
          type: 'assessment_assignment_published',
          title,
          body,
          path: '/exams/date-sheet',
          moduleKey: 'exam',
          resource: 'assessment-assignment',
          resourceId: String(assignment._id),
          meta: { sessionId: String(session._id), name: assignment.name },
        })
      )
    );
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[assessment-assignment] parent notify failed:', err.message);
  }
}

/**
 * Results approval per assignment (for the Tests / Exams list pages):
 *   tests → how many subject tests are approved; exams → approved when every result is approved.
 * Adds a.resultsApproval = { approved, total, state: 'approved' | 'partial' | 'unapproved' | 'none' }.
 */
async function attachResultsApproval(rows) {
  if (!rows || !rows.length) return rows;
  const AcademyClassTest = require('../../models/academy/AcademyClassTest');
  const Result = require('../../models/Result');
  const idOf = (v) => String((v && v._id) || v || '');
  const testIds = [];
  const examIds = [];
  rows.forEach((a) => {
    if (a.category === 'exam') {
      if (a.examId) examIds.push(idOf(a.examId));
    } else {
      (a.papers || []).forEach((p) => p.classTestId && testIds.push(idOf(p.classTestId)));
    }
  });
  const tests = testIds.length
    ? await AcademyClassTest.find({ _id: { $in: testIds } }).select('_id resultsPublished').lean()
    : [];
  const testApproved = new Map(tests.map((t) => [String(t._id), t.resultsPublished !== false]));
  const examDocs = examIds.length
    ? await require('../../models/Exam').find({ _id: { $in: examIds } }).select('_id approvedSubjects').lean()
    : [];
  const examApprovedSubs = new Map(examDocs.map((e) => [String(e._id), new Set((e.approvedSubjects || []).map(String))]));
  const examCounts = new Map();
  if (examIds.length) {
    const agg = await Result.aggregate([
      { $match: { exam: { $in: examIds.map((x) => new (require('mongoose').Types.ObjectId)(x)) } } },
      { $group: { _id: '$exam', total: { $sum: 1 }, approved: { $sum: { $cond: ['$isPublished', 1, 0] } } } },
    ]);
    agg.forEach((g) => examCounts.set(String(g._id), { total: g.total, approved: g.approved }));
  }
  const stateOf = (approved, total) =>
    !total ? 'none' : approved === total ? 'approved' : approved ? 'partial' : 'unapproved';
  rows.forEach((a) => {
    if (a.category === 'exam') {
      const c = examCounts.get(idOf(a.examId)) || { total: 0, approved: 0 };
      // An exam is approved as a whole (all results), so partial counts as unapproved.
      const state = !c.total ? 'none' : c.approved === c.total ? 'approved' : 'unapproved';
      a.resultsApproval = { approved: c.approved, total: c.total, state };
      const subs = examApprovedSubs.get(idOf(a.examId)) || new Set();
      (a.papers || []).forEach((p) => {
        p.approved = state === 'approved' || subs.has(idOf(p.subjectId));
      });
    } else {
      const ids = (a.papers || []).map((p) => p.classTestId && idOf(p.classTestId)).filter(Boolean);
      const known = ids.filter((id) => testApproved.has(id));
      const approved = known.filter((id) => testApproved.get(id)).length;
      a.resultsApproval = { approved, total: known.length, state: stateOf(approved, known.length) };
      (a.papers || []).forEach((p) => {
        p.approved = Boolean(p.classTestId && testApproved.get(idOf(p.classTestId)));
      });
    }
  });
  return rows;
}

async function getPublishedDateSheet(sessionId, { classId, sectionId } = {}) {
  const session = await getSession(sessionId);
  const q = { sessionId, status: 'published' };
  if (classId) q.classId = classId;
  if (sectionId) q.sectionId = sectionId;

  const assignments = await AssessmentAssignment.find(q).populate(ASSIGN_POPULATE).lean();
  const rows = [];

  for (const a of assignments) {
    for (const paper of (a.papers || []).filter(paperReady)) {
      const subj = paper.subjectId;
      rows.push({
        category: a.category,
        assessmentType: a.assessmentType,
        assessmentTypeLabel: assessmentTypeLabel(a.assessmentType),
        testName: a.name,
        className: typeof a.classId === 'object' ? a.classId.className : '',
        classId: String(a.classId?._id || a.classId || ''),
        sectionName: typeof a.sectionId === 'object' ? a.sectionId?.sectionName || '' : '',
        sectionId: a.sectionId ? String(a.sectionId._id || a.sectionId) : '',
        disciplineName:
          typeof a.disciplineId === 'object' ? a.disciplineId?.name || '' : '',
        disciplineId: a.disciplineId ? String(a.disciplineId._id || a.disciplineId) : '',
        subjectName: typeof subj === 'object' ? subj.subjectName : '',
        subjectId: String(subj?._id || subj || ''),
        totalMarks: paper.totalMarks,
        examDate: paper.examDate,
        syllabus: paper.syllabus || '',
        classTestId: paper.classTestId ? String(paper.classTestId) : '',
        examId: a.examId ? String(a.examId) : '',
        assignmentId: String(a._id),
      });
    }
  }

  rows.sort((a, b) => new Date(a.examDate) - new Date(b.examDate));

  return {
    session,
    publishedAt: assignments.reduce((max, a) => {
      if (!a.publishedAt) return max;
      if (!max || new Date(a.publishedAt) > new Date(max)) return a.publishedAt;
      return max;
    }, null),
    rows,
  };
}

module.exports = {
  getPlan,
  addCatalogItem,
  deleteCatalogItem,
  clearPlan,
  updateCatalogItem,
  listAssignments,
  getTeacherTestScope,
  createAssignment,
  updateAssignment,
  upsertAssignmentPapers,
  deleteAssignment,
  publishAssignment,
  getPublishedDateSheet,
};
