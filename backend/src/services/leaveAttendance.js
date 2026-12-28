/**
 * Leave requests → attendance.
 *
 * Approving marks each school day of the request as `leave`. Weekly off days and holidays are
 * skipped, and a day the person actually attended (present / late) is never overwritten. Rows
 * carry the request id, so cancelling an approved leave undoes exactly those marks.
 */
const AcademyAttendance = require('../models/academy/AcademyAttendance');
const AcademyStudent = require('../models/academy/AcademyStudent');
const StaffAttendance = require('../models/StaffAttendance');
const StaffPeriodAttendance = require('../models/StaffPeriodAttendance');
const User = require('../models/User');
const { dayBounds, todayYmd } = require('../utils/schoolDay');
const { isWorkingDayOn } = require('../utils/workingDays');
const { loadExpectationContext } = require('./academy/attendanceExpectationService');
const { activeSession } = require('./aiAttendance/attendanceStatusFromTimetable');
const { holidayClosureForSession } = require('./holidayService');

const DAY_LEVEL = { $or: [{ subjectId: { $exists: false } }, { subjectId: null }] };
const ATTENDED = ['present', 'late', 'half_day'];

function eachDay(startDate, endDate) {
  const days = [];
  const d = new Date(`${startDate}T12:00:00Z`);
  for (let ymd = startDate; ymd <= endDate; ymd = d.toISOString().slice(0, 10)) {
    days.push(ymd);
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return days;
}

const onDay = (ymd) => {
  const { start, end } = dayBounds(ymd);
  return { $gte: start, $lte: end };
};

/** Days of the range on which this person is expected at the academy. */
async function schoolDaysFor({ kind, student, applicant, startDate, endDate }) {
  const days = eachDay(startDate, endDate);
  if (kind === 'student') {
    const doc = await AcademyStudent.findById(student)
      .select('classId sectionId selectedSubjects isFullPackage activatedAt enrolledAt')
      .lean();
    if (!doc) return [];
    const { isExpected } = await loadExpectationContext([doc]);
    return days.filter((ymd) => isExpected(doc, ymd));
  }
  const [session, user] = await Promise.all([
    activeSession(),
    User.findById(applicant).select('role').populate('role', 'name').lean(),
  ]);
  const closure = await holidayClosureForSession(session?._id);
  const group = user?.role?.name === 'teacher' ? 'teachers' : 'staff';
  return days.filter((ymd) => isWorkingDayOn(session, ymd) && !closure(ymd)[group]);
}

/** Set one day to leave unless the person attended. Returns whether the day is now on leave. */
async function setLeave(Model, person, ymd, fields) {
  const filter = { ...person, date: onDay(ymd), ...(person.studentId ? DAY_LEVEL : {}) };
  const update = () =>
    Model.findOneAndUpdate(
      { ...filter, status: { $nin: [...ATTENDED, 'leave'] } },
      { $set: fields, $unset: { checkIn: 1, checkOut: 1, confidence: 1, parentNotifiedAt: 1 } }
    );
  if (await update()) return true;
  const existing = await Model.findOne(filter).select('status').lean();
  if (existing) return existing.status === 'leave';
  try {
    await Model.create({ ...person, date: dayBounds(ymd).start, ...fields });
    return true;
  } catch (err) {
    if (err?.code !== 11000) throw err;
    // Marked by someone else in the same moment: apply the same rule to their row.
    return Boolean(await update());
  }
}

/** Marks the approved request in attendance and returns the days that are now on leave. */
async function markLeave(request, reviewerId) {
  const days = await schoolDaysFor(request);
  const fields = {
    status: 'leave',
    source: 'manual',
    notes: `Approved leave: ${request.reason}`.slice(0, 300),
    markedBy: reviewerId,
    leaveRequest: request._id,
  };
  const marked = [];
  for (const ymd of days) {
    if (request.kind === 'student') {
       
      if (await setLeave(AcademyAttendance, { studentId: request.student }, ymd, fields)) marked.push(ymd);
      continue;
    }
    const periods = { userId: request.applicant, day: ymd };
    // Took at least one class that day: not a leave day.
     
    if (await StaffPeriodAttendance.exists({ ...periods, status: { $in: ['present', 'late', 'left_early'] } })) continue;
     
    if (!(await setLeave(StaffAttendance, { userId: request.applicant }, ymd, fields))) continue;
    // Class-wise marks win over the day mark, so classes already saved as absent follow.
     
    await StaffPeriodAttendance.updateMany({ ...periods, status: 'absent' }, { $set: { status: 'leave', markedBy: reviewerId } });
    marked.push(ymd);
  }
  return marked;
}

/** Undo: past days become absent, today and later go back to unmarked. */
async function unmarkLeave(request, reviewerId) {
  const today = todayYmd();
  const Model = request.kind === 'student' ? AcademyAttendance : StaffAttendance;
  const mine = { leaveRequest: request._id, status: 'leave' };
  const { start } = dayBounds(today);
  await Model.updateMany(
    { ...mine, date: { $lt: start } },
    { $set: { status: 'absent', notes: 'Leave cancelled', markedBy: reviewerId }, $unset: { leaveRequest: 1 } }
  );
  await Model.deleteMany({ ...mine, date: { $gte: start } });
  if (request.kind === 'staff' && request.markedDays?.length) {
    const periods = { userId: request.applicant, status: 'leave' };
    await StaffPeriodAttendance.updateMany(
      { ...periods, day: { $in: request.markedDays.filter((d) => d < today) } },
      { $set: { status: 'absent', markedBy: reviewerId } }
    );
    await StaffPeriodAttendance.deleteMany({ ...periods, day: { $in: request.markedDays.filter((d) => d >= today) } });
  }
}

module.exports = { schoolDaysFor, markLeave, unmarkLeave };
