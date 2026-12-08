/**
 * Parent ↔ teacher appointment booking.
 *
 * Flow: parent picks one of their child's teachers, a date and a free slot (slots come
 * from the published timetable: periods where the teacher is at the academy but has no class) → request is `pending` and the teacher is notified →
 * teacher approves / rejects (parent notified) → either side may cancel (other side notified).
 *
 * Every period of a teaching day is listed. Periods where the teacher has a lecture are
 * shown as blocked ("in_class"); every other period is bookable unless it is in the past
 * or already held by another pending/approved booking. Non-working days, holidays and
 * the teacher's leave days are closed.
 */
const mongoose = require('mongoose');
const Appointment = require('../models/Appointment');
const TeacherAvailability = require('../models/TeacherAvailability');
const Session = require('../models/Session');
const User = require('../models/User');
const Holiday = require('../models/Holiday');
const TeacherAssignment = require('../models/timetable/TeacherAssignment');
const TimetableVersion = require('../models/timetable/TimetableVersion');
const ScheduleSlot = require('../models/timetable/ScheduleSlot');
const PeriodTemplate = require('../models/timetable/PeriodTemplate');
const TimetableSettings = require('../models/timetable/TimetableSettings');
const StaffAttendance = require('../models/StaffAttendance');
const ApiError = require('../utils/ApiError');
const { isSystemAdmin } = require('../utils/systemAdmin');
const { roleNameOf, linkedStudentsForParent } = require('../utils/parentScope');
const { todayYmd, minutesSinceMidnight, formatWallClock, dayBounds } = require('../utils/schoolDay');
const { isWorkingDayOn } = require('../utils/workingDays');
const { createNotificationForUser, emitModuleSync } = require('./realtime/realtimeService');

const MODULE_KEY = 'parentMeetings';
const PANEL_PATH = '/parent-meetings';
const MAX_DAYS_AHEAD = 60;

// ─── time helpers ────────────────────────────────────────────────────────────

/** "08:40", "8:40", "08:40 PM" → minutes since midnight, or null. */
function toMinutes(value) {
  const s = String(value || '').trim();
  const m = s.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2]);
  if (m[3]) {
    const mer = m[3].toUpperCase();
    if (mer === 'PM' && h < 12) h += 12;
    if (mer === 'AM' && h === 12) h = 0;
  }
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

function toHHMM(minutes) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function overlaps(aStart, aEnd, bStart, bEnd) {
  return aStart < bEnd && bStart < aEnd;
}

function weekdayOfYmd(ymd) {
  // Noon UTC avoids any DST/offset edge flipping the calendar day.
  return new Date(`${ymd}T12:00:00Z`)
    .toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' })
    .toLowerCase();
}

function addDaysYmd(ymd, days) {
  const d = new Date(`${ymd}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function prettyDate(ymd) {
  return new Date(`${ymd}T12:00:00Z`).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

// ─── access helpers ──────────────────────────────────────────────────────────

function roleOf(req) {
  if (isSystemAdmin(req.user)) return 'admin';
  const name = roleNameOf(req).toLowerCase();
  if (name === 'parent' || name === 'teacher' || name === 'admin') return name;
  return name;
}

function assertRole(req, allowed) {
  const role = roleOf(req);
  if (!allowed.includes(role)) throw new ApiError(403, 'You do not have access to this action');
  return role;
}

function isObjectId(id) {
  return mongoose.Types.ObjectId.isValid(String(id || ''));
}

async function activeSession() {
  return Session.findOne({ isActive: true })
    .select('_id timezone workingDays workingDaysHistory')
    .lean();
}

// ─── teachers of a child ─────────────────────────────────────────────────────

/** Teachers who teach a section in the session: assignments + published timetable. */
async function teachersForSection(sessionId, sectionId) {
  const bySubjects = new Map(); // teacherId → Set(subjectName)
  const add = (teacher, subject) => {
    if (!teacher) return;
    const id = String(teacher._id || teacher);
    if (!bySubjects.has(id)) bySubjects.set(id, new Set());
    const name = subject?.subjectName;
    if (name) bySubjects.get(id).add(name);
  };

  const assignments = await TeacherAssignment.find({
    session: sessionId,
    section: sectionId,
    isActive: { $ne: false },
  })
    .populate('subject', 'subjectName')
    .lean();
  assignments.forEach((a) => add(a.teacher, a.subject));

  const version = await TimetableVersion.findOne({
    session: sessionId,
    section: sectionId,
    status: 'published',
  })
    .select('_id')
    .lean();
  if (version) {
    const slots = await ScheduleSlot.find({ timetableVersion: version._id, cancelled: { $ne: true } })
      .select('teacher subject parallelEntries')
      .populate('subject', 'subjectName')
      .populate('parallelEntries.subject', 'subjectName')
      .lean();
    slots.forEach((s) => {
      add(s.teacher, s.subject);
      (s.parallelEntries || []).forEach((p) => add(p.teacher, p.subject));
    });
  }
  return bySubjects;
}

async function listTeachersForParent(req, studentId) {
  assertRole(req, ['parent']);
  const kids = await linkedStudentsForParent(req, { select: '_id studentName classId sectionId' });
  if (!kids.length) return [];
  const kid = studentId ? kids.find((k) => String(k._id) === String(studentId)) : kids[0];
  if (!kid) throw new ApiError(403, 'This student is not linked to your account');
  if (!kid.sectionId) return [];

  const session = await activeSession();
  if (!session) return [];

  const map = await teachersForSection(session._id, kid.sectionId);
  const ids = [...map.keys()];
  if (!ids.length) return [];

  const [users, availability, plans] = await Promise.all([
    User.find({ _id: { $in: ids }, isActive: true }).select('name profileImage designation').lean(),
    TeacherAvailability.find({ teacher: { $in: ids } }).lean(),
    teacherWeekPlans(ids, session._id),
  ]);
  const availByTeacher = new Map(availability.map((a) => [String(a.teacher), a]));

  return users
    .map((u) => {
      const a = availByTeacher.get(String(u._id));
      const week = plans.get(String(u._id)) || {};
      const active = !a || a.active !== false;
      const days = active
        ? WEEK.filter((d) => week[d]?.periods?.some((p) => p.status === 'free'))
        : [];
      return {
        _id: String(u._id),
        name: u.name,
        profileImage: u.profileImage || '',
        designation: u.designation || '',
        subjects: [...(map.get(String(u._id)) || [])].sort(),
        availableDays: days,
        mode: a?.mode || 'in_person',
        location: a?.location || '',
        note: a?.note || '',
        acceptingBookings: days.length > 0,
      };
    })
    .sort((a, b) => Number(b.acceptingBookings) - Number(a.acceptingBookings) || a.name.localeCompare(b.name));
}

/** Parent may only book a teacher who teaches that child. */
async function assertTeacherTeachesChild(req, teacherId, studentId) {
  const kids = await linkedStudentsForParent(req, { select: '_id studentName sectionId' });
  const kid = kids.find((k) => String(k._id) === String(studentId));
  if (!kid) throw new ApiError(403, 'This student is not linked to your account');
  const session = await activeSession();
  if (!session || !kid.sectionId) throw new ApiError(400, 'No active session or section for this student');
  const map = await teachersForSection(session._id, kid.sectionId);
  if (!map.has(String(teacherId))) {
    throw new ApiError(403, "This teacher does not teach your child's section");
  }
  return { kid, session };
}

// ─── meeting periods from the timetable ──────────────────────────────────────
//
// Teachers do not enter meeting hours. On a day they teach, every lecture period of the
// academy is listed: periods with one of their own lectures are 'class' (shown to parents as
// blocked), every other period is 'free' and open for meetings. A day with no classes at
// all means the teacher is not at the academy, so there are no meetings that day.
// Each period is cut into `slotMinutes` pieces for booking.

const WEEK = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

/** Lecture periods of a template as { ids, label, start, end } (minutes). */
function lecturePeriods(template) {
  return (template?.slots || [])
    .filter((p) => !p.type || p.type === 'lecture')
    .map((p) => ({
      id: String(p._id),
      label: p.label || `Period ${p.order}`,
      order: p.order,
      start: toMinutes(p.startTime),
      end: toMinutes(p.endTime),
    }))
    .filter((p) => p.start != null && p.end != null && p.end > p.start);
}

async function timetableContext(sessionId) {
  const [versions, settings] = await Promise.all([
    TimetableVersion.find({ session: sessionId, status: 'published' })
      .select('_id periodTemplate')
      .populate({ path: 'periodTemplate', select: 'slots' })
      .lean(),
    TimetableSettings.findOne({ session: sessionId }).select('defaultPeriodTemplate').lean(),
  ]);
  let fallback = null;
  if (settings?.defaultPeriodTemplate) {
    fallback = await PeriodTemplate.findById(settings.defaultPeriodTemplate).select('slots').lean();
  }
  if (!fallback) {
    fallback = await PeriodTemplate.findOne({ session: sessionId, isDefault: true, isActive: true })
      .select('slots')
      .lean();
  }
  const periodsByVersion = new Map(versions.map((v) => [String(v._id), lecturePeriods(v.periodTemplate)]));
  return {
    versionIds: versions.map((v) => v._id),
    periodsByVersion,
    fallbackPeriods: lecturePeriods(fallback),
  };
}

/**
 * Weekly meeting plan for each teacher.
 * @returns {Map<teacherId, Record<weekday, { onCampus: boolean, periods: Array<{
 *   label, startTime, endTime, status: 'class'|'free' }> }>>}
 */
async function teacherWeekPlans(teacherIds, sessionId) {
  const ids = [...new Set(teacherIds.map(String))].filter(isObjectId);
  const out = new Map();
  if (!ids.length) return out;
  const tids = ids.map((id) => new mongoose.Types.ObjectId(id));
  const ctx = await timetableContext(sessionId);

  const slots = ctx.versionIds.length
    ? await ScheduleSlot.find({
        timetableVersion: { $in: ctx.versionIds },
        cancelled: { $ne: true },
        $or: [{ teacher: { $in: tids } }, { 'parallelEntries.teacher': { $in: tids } }],
      })
        .select('timetableVersion periodId day teacher parallelEntries.teacher')
        .lean()
    : [];

  // teacher → { versions:Set, classes: day → [[start,end]] }
  const info = new Map(ids.map((id) => [id, { versions: new Set(), classes: new Map() }]));
  slots.forEach((s) => {
    const vid = String(s.timetableVersion);
    const period = (ctx.periodsByVersion.get(vid) || []).find((p) => p.id === String(s.periodId));
    const teachers = new Set([s.teacher, ...(s.parallelEntries || []).map((p) => p.teacher)].map(String));
    teachers.forEach((t) => {
      const row = info.get(t);
      if (!row) return;
      row.versions.add(vid);
      if (!period) return;
      if (!row.classes.has(s.day)) row.classes.set(s.day, []);
      row.classes.get(s.day).push([period.start, period.end]);
    });
  });

  ids.forEach((tid) => {
    const row = info.get(tid);
    // Period grid: lecture periods of every template this teacher teaches on (deduped by time).
    const grid = new Map();
    const sources = row.versions.size
      ? [...row.versions].map((v) => ctx.periodsByVersion.get(v) || [])
      : [ctx.fallbackPeriods];
    sources.flat().forEach((p) => {
      const key = `${p.start}-${p.end}`;
      if (!grid.has(key)) grid.set(key, { ...p, ids: new Set() });
      grid.get(key).ids.add(p.id);
    });
    const periods = [...grid.values()].sort((a, b) => a.start - b.start);

    const week = {};
    WEEK.forEach((day) => {
      const classes = row.classes.get(day) || [];
      if (!classes.length) {
        week[day] = { onCampus: false, periods: [] };
        return;
      }
      // Only a lecture blocks a period: every period without one is open for meetings.
      const list = periods.map((p) => ({
        label: p.label,
        startTime: toHHMM(p.start),
        endTime: toHHMM(p.end),
        status: classes.some(([a, b]) => overlaps(p.start, p.end, a, b)) ? 'class' : 'free',
      }));
      week[day] = { onCampus: true, periods: list };
    });
    out.set(tid, week);
  });
  return out;
}

async function holidayOn(sessionId, ymd) {
  return Holiday.findOne({
    sessionId,
    status: 'approved',
    'appliesTo.teachers': { $ne: false },
    startDate: { $lte: ymd },
    endDate: { $gte: ymd },
  })
    .select('name')
    .lean();
}

/** Teacher marked on leave / absent for that day in staff attendance. */
async function teacherOffOn(teacherId, ymd, tz) {
  const { start, end } = dayBounds(ymd, tz);
  return StaffAttendance.findOne({
    userId: teacherId,
    date: { $gte: start, $lte: end },
    status: { $in: ['leave', 'absent'] },
  })
    .select('status')
    .lean();
}

/**
 * Every meeting slot of a teacher on `date`, each flagged available or not.
 * @returns {{ date, weekday, closedReason: string|null, slots: Array }}
 */
async function computeSlots(teacherId, date, { excludeAppointmentId } = {}) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) throw new ApiError(400, 'date must be YYYY-MM-DD');
  if (!isObjectId(teacherId)) throw new ApiError(400, 'Invalid teacher');

  const session = await activeSession();
  const tz = session?.timezone;
  const today = todayYmd(tz);
  const weekday = weekdayOfYmd(date);
  const result = { date, weekday, closedReason: null, slots: [] };
  const close = (reason) => {
    result.closedReason = reason;
    return result;
  };

  if (!session) return close('No active academic session');
  if (date < today) return close('This date has passed');
  if (date > addDaysYmd(today, MAX_DAYS_AHEAD)) return close(`Bookings open up to ${MAX_DAYS_AHEAD} days ahead`);

  const avail = await TeacherAvailability.findOne({ teacher: teacherId }).lean();
  if (avail && avail.active === false) return close('This teacher is not accepting meeting requests right now');
  if (!isWorkingDayOn(session, date)) return close('The academy is closed on this day');

  const [holiday, off] = await Promise.all([holidayOn(session._id, date), teacherOffOn(teacherId, date, tz)]);
  if (holiday) return close(`Holiday: ${holiday.name}`);
  if (off) return close('The teacher is on leave on this day');

  const plan = (await teacherWeekPlans([teacherId], session._id)).get(String(teacherId))?.[weekday];
  if (!plan?.onCampus) return close('The teacher has no classes on this day, so they are not at the academy');
  if (!plan.periods.some((p) => p.status === 'free')) {
    return close('The teacher is busy with classes all day. Please choose another day.');
  }

  const booked = await Appointment.find({
    teacher: teacherId,
    date,
    holdsSlot: true,
    ...(excludeAppointmentId ? { _id: { $ne: excludeAppointmentId } } : {}),
  })
    .select('startTime endTime')
    .lean();
  const bookedRanges = booked.map((b) => [toMinutes(b.startTime), toMinutes(b.endTime)]);
  const nowMin = date === today ? minutesSinceMidnight(new Date(), tz) : -1;
  const step = Math.max(5, Number(avail?.slotMinutes) || 15);

  // All periods are listed so parents see the whole day; lecture periods come back blocked.
  plan.periods.forEach((p) => {
    const pStart = toMinutes(p.startTime);
    const pEnd = toMinutes(p.endTime);
    for (let t = pStart; t + step <= pEnd; t += step) {
      const end = t + step;
      let reason = null;
      if (p.status === 'class') reason = 'in_class';
      else if (t <= nowMin) reason = 'past';
      else if (bookedRanges.some(([a, b]) => overlaps(t, end, a, b))) reason = 'booked';
      result.slots.push({
        startTime: toHHMM(t),
        endTime: toHHMM(end),
        label: `${formatWallClock(toHHMM(t))} – ${formatWallClock(toHHMM(end))}`,
        period: p.label,
        available: !reason,
        reason,
      });
    }
  });
  if (!result.slots.length) return close('The free periods on this day are shorter than one meeting');
  return result;
}

async function slotsForParent(req, teacherId, date) {
  assertRole(req, ['parent', 'admin', 'teacher']);
  return computeSlots(teacherId, date);
}

// ─── meeting settings (teacher) ──────────────────────────────────────────────

function teacherIdFor(req, role, param) {
  return role === 'admin' && param && isObjectId(param) ? param : req.user._id;
}

async function getAvailability(req, teacherIdParam) {
  const role = assertRole(req, ['teacher', 'admin']);
  const teacherId = teacherIdFor(req, role, teacherIdParam);
  const doc = await TeacherAvailability.findOne({ teacher: teacherId })
    .select('teacher slotMinutes mode location note active')
    .lean();
  return (
    doc || {
      teacher: String(teacherId),
      slotMinutes: 15,
      mode: 'in_person',
      location: '',
      note: '',
      active: true,
    }
  );
}

async function saveAvailability(req, body) {
  const role = assertRole(req, ['teacher', 'admin']);
  const teacherId = teacherIdFor(req, role, body.teacher);
  const doc = await TeacherAvailability.findOneAndUpdate(
    { teacher: teacherId },
    {
      $set: {
        slotMinutes: body.slotMinutes,
        mode: body.mode,
        location: body.location || '',
        note: body.note || '',
        active: body.active !== false,
      },
      $unset: { windows: 1 },
    },
    { new: true, upsert: true, setDefaultsOnInsert: true, runValidators: true }
  )
    .select('teacher slotMinutes mode location note active')
    .lean();
  emitModuleSync(MODULE_KEY, 'availability', 'updated', { id: String(teacherId) });
  return doc;
}

/** Teacher's weekly meeting plan from the timetable (read-only view for the teacher). */
async function myMeetingPlan(req, teacherIdParam) {
  const role = assertRole(req, ['teacher', 'admin']);
  const teacherId = teacherIdFor(req, role, teacherIdParam);
  const session = await activeSession();
  if (!session) return { week: {} };
  const plans = await teacherWeekPlans([teacherId], session._id);
  return { week: plans.get(String(teacherId)) || {} };
}

// ─── appointments ────────────────────────────────────────────────────────────

const POPULATE = [
  { path: 'teacher', select: 'name profileImage designation phone' },
  { path: 'parent', select: 'name phone email profileImage' },
  { path: 'student', select: 'studentName rollNumber classId sectionId' },
];

function serialize(a) {
  const o = a.toObject ? a.toObject() : a;
  return {
    ...o,
    _id: String(o._id),
    label: `${formatWallClock(o.startTime)} – ${formatWallClock(o.endTime)}`,
    dateLabel: prettyDate(o.date),
  };
}

async function notifySafe(userId, doc) {
  try {
    await createNotificationForUser(userId, doc);
  } catch (err) {
    console.error('[appointments] notification failed:', err.message);
  }
}

function sync(action, appt) {
  emitModuleSync(MODULE_KEY, 'appointments', action, {
    id: String(appt._id),
    teacher: String(appt.teacher?._id || appt.teacher),
    parent: String(appt.parent?._id || appt.parent),
    status: appt.status,
  });
}

async function createAppointment(req, body) {
  assertRole(req, ['parent']);
  const { teacher, student, date, startTime, reason } = body;
  const { kid, session } = await assertTeacherTeachesChild(req, teacher, student);

  const day = await computeSlots(teacher, date);
  if (day.closedReason) throw new ApiError(400, day.closedReason);
  const slot = day.slots.find((s) => s.startTime === toHHMM(toMinutes(startTime)));
  if (!slot) throw new ApiError(400, 'That time is not one of the teacher’s meeting slots');
  if (!slot.available) {
    const why = {
      past: 'That time has already passed',
      in_class: 'The teacher is in class at that time',
      booked: 'That slot was just booked by someone else. Please pick another time.',
    };
    throw new ApiError(409, why[slot.reason] || 'That slot is not available');
  }

  const avail = await TeacherAvailability.findOne({ teacher }).select('mode').lean();
  let mode = body.mode || 'in_person';
  if (avail?.mode === 'in_person' || avail?.mode === 'online') mode = avail.mode;

  let appt;
  try {
    appt = await Appointment.create({
      teacher,
      parent: req.user._id,
      student,
      session: session._id,
      date,
      startTime: slot.startTime,
      endTime: slot.endTime,
      reason,
      mode,
      status: 'pending',
    });
  } catch (err) {
    if (err?.code === 11000) {
      throw new ApiError(409, 'That slot was just booked by someone else. Please pick another time.');
    }
    throw err;
  }
  await appt.populate(POPULATE);

  await notifySafe(teacher, {
    type: 'appointment_requested',
    title: 'New parent meeting request',
    body: `${req.user.name} (parent of ${kid.studentName}) requested ${prettyDate(date)} at ${formatWallClock(slot.startTime)}: ${reason}`.slice(0, 300),
    path: PANEL_PATH,
    moduleKey: MODULE_KEY,
    resource: 'appointments',
    resourceId: String(appt._id),
    meta: { date, startTime: slot.startTime, studentName: kid.studentName, parentName: req.user.name },
  });
  sync('created', appt);
  return serialize(appt);
}

async function listAppointments(req, query = {}) {
  const role = assertRole(req, ['parent', 'teacher', 'admin']);
  const filter = {};
  if (role === 'parent') filter.parent = req.user._id;
  else if (role === 'teacher') filter.teacher = req.user._id;
  else if (query.teacher && isObjectId(query.teacher)) filter.teacher = query.teacher;

  if (query.status) filter.status = { $in: String(query.status).split(',') };
  const session = await activeSession();
  const today = todayYmd(session?.timezone);
  if (query.scope === 'upcoming') filter.date = { $gte: today };
  if (query.scope === 'past') filter.date = { $lt: today };

  const rows = await Appointment.find(filter)
    .sort({ date: query.scope === 'past' ? -1 : 1, startTime: 1 })
    .limit(Math.min(Number(query.limit) || 200, 500))
    .populate(POPULATE)
    .lean();
  return rows.map(serialize);
}

async function loadForAction(req, id) {
  if (!isObjectId(id)) throw new ApiError(400, 'Invalid appointment');
  const appt = await Appointment.findById(id);
  if (!appt) throw new ApiError(404, 'Appointment not found');
  const role = roleOf(req);
  const uid = String(req.user._id);
  const isTeacher = String(appt.teacher) === uid;
  const isParent = String(appt.parent) === uid;
  if (role !== 'admin' && !isTeacher && !isParent) throw new ApiError(403, 'Access denied');
  return { appt, role, isTeacher, isParent };
}

async function respond(req, id, decision, note) {
  const { appt, role, isTeacher } = await loadForAction(req, id);
  if (!isTeacher && role !== 'admin') throw new ApiError(403, 'Only the teacher can respond to this request');
  if (appt.status !== 'pending') throw new ApiError(400, `This request is already ${appt.status}`);

  const parentId = appt.parent;
  appt.status = decision === 'approve' ? 'approved' : 'rejected';
  appt.teacherNote = note || '';
  appt.respondedAt = new Date();
  await appt.save();
  await appt.populate(POPULATE);

  const teacherName = appt.teacher?.name || 'The teacher';
  const when = `${prettyDate(appt.date)} at ${formatWallClock(appt.startTime)}`;
  await notifySafe(parentId, {
    type: decision === 'approve' ? 'appointment_approved' : 'appointment_rejected',
    title: decision === 'approve' ? 'Meeting confirmed' : 'Meeting request declined',
    body:
      decision === 'approve'
        ? `${teacherName} confirmed your meeting on ${when}.${note ? ` Note: ${note}` : ''}`
        : `${teacherName} could not meet on ${when}.${note ? ` Reason: ${note}` : ' Please choose another time.'}`,
    path: PANEL_PATH,
    moduleKey: MODULE_KEY,
    resource: 'appointments',
    resourceId: String(appt._id),
    meta: { date: appt.date, startTime: appt.startTime, status: appt.status },
  });
  sync(appt.status, appt);
  return serialize(appt);
}

/**
 * Teacher (or admin) changes the date/time of a pending or approved meeting to any time they
 * choose (free entry, not limited to timetable slots). The meeting is confirmed at the new time
 * and both the parent and the teacher are notified.
 */
async function rescheduleAppointment(req, id, { date, startTime, endTime, note } = {}) {
  const { appt, role, isTeacher } = await loadForAction(req, id);
  if (!isTeacher && role !== 'admin') throw new ApiError(403, 'Only the teacher can change the meeting time');
  if (!['pending', 'approved'].includes(appt.status)) {
    throw new ApiError(400, `This meeting is already ${appt.status}`);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) throw new ApiError(400, 'date must be YYYY-MM-DD');

  const start = toMinutes(startTime);
  if (start == null) throw new ApiError(400, 'Enter a valid start time');
  // End time: as entered, or keep the meeting's current length.
  const oldLength = Math.max(5, (toMinutes(appt.endTime) ?? 0) - (toMinutes(appt.startTime) ?? 0)) || 15;
  const end = endTime ? toMinutes(endTime) : start + oldLength;
  if (end == null || end <= start) throw new ApiError(400, 'End time must be after the start time');
  if (end > 24 * 60) throw new ApiError(400, 'The meeting must end on the same day');

  const session = await activeSession();
  const tz = session?.timezone;
  const today = todayYmd(tz);
  if (date < today || (date === today && start <= minutesSinceMidnight(new Date(), tz))) {
    throw new ApiError(400, 'That time has already passed');
  }
  if (appt.date === date && appt.startTime === toHHMM(start) && appt.endTime === toHHMM(end)) {
    throw new ApiError(400, 'Pick a different time from the current one');
  }

  // Do not double-book the teacher with another live meeting.
  const others = await Appointment.find({
    teacher: appt.teacher,
    date,
    holdsSlot: true,
    _id: { $ne: appt._id },
  })
    .select('startTime endTime')
    .lean();
  const clash = others.find((o) => overlaps(start, end, toMinutes(o.startTime), toMinutes(o.endTime)));
  if (clash) {
    throw new ApiError(
      409,
      `You already have a meeting from ${formatWallClock(clash.startTime)} to ${formatWallClock(clash.endTime)} that day`
    );
  }
  const slot = { startTime: toHHMM(start), endTime: toHHMM(end) };

  const oldWhen = `${prettyDate(appt.date)} at ${formatWallClock(appt.startTime)}`;
  appt.rescheduledFrom = { date: appt.date, startTime: appt.startTime, endTime: appt.endTime };
  appt.rescheduledAt = new Date();
  appt.date = date;
  appt.startTime = slot.startTime;
  appt.endTime = slot.endTime;
  appt.status = 'approved';
  appt.respondedAt = new Date();
  appt.reminderSentAt = undefined;
  if (note !== undefined) appt.teacherNote = note || '';
  try {
    await appt.save();
  } catch (err) {
    if (err?.code === 11000) {
      throw new ApiError(409, 'That slot was just booked by someone else. Please pick another time.');
    }
    throw err;
  }
  await appt.populate(POPULATE);

  const newWhen = `${prettyDate(appt.date)} at ${formatWallClock(appt.startTime)}`;
  const studentName = appt.student?.studentName || 'the student';
  const base = {
    type: 'appointment_rescheduled',
    title: 'Meeting time changed',
    path: PANEL_PATH,
    moduleKey: MODULE_KEY,
    resource: 'appointments',
    resourceId: String(appt._id),
    meta: { date: appt.date, startTime: appt.startTime, status: appt.status, from: appt.rescheduledFrom },
  };
  await notifySafe(appt.parent?._id || appt.parent, {
    ...base,
    body: `${appt.teacher?.name || 'The teacher'} changed your meeting from ${oldWhen} to ${newWhen}. It is confirmed.${note ? ` Note: ${note}` : ''}`.slice(0, 300),
  });
  await notifySafe(appt.teacher?._id || appt.teacher, {
    ...base,
    body: `Meeting with ${appt.parent?.name || 'the parent'} (${studentName}) moved from ${oldWhen} to ${newWhen}. The parent has been notified.`.slice(0, 300),
  });
  sync('rescheduled', appt);
  return serialize(appt);
}

async function cancelAppointment(req, id, reason) {
  const { appt, role, isTeacher, isParent } = await loadForAction(req, id);
  if (!['pending', 'approved'].includes(appt.status)) {
    throw new ApiError(400, `This meeting is already ${appt.status}`);
  }
  const { teacher: teacherId, parent: parentId } = appt;
  appt.status = 'cancelled';
  appt.cancelReason = reason || '';
  appt.cancelledBy = isParent ? 'parent' : isTeacher ? 'teacher' : role === 'admin' ? 'admin' : null;
  await appt.save();
  await appt.populate(POPULATE);

  const when = `${prettyDate(appt.date)} at ${formatWallClock(appt.startTime)}`;
  const base = {
    type: 'appointment_cancelled',
    title: 'Meeting cancelled',
    path: PANEL_PATH,
    moduleKey: MODULE_KEY,
    resource: 'appointments',
    resourceId: String(appt._id),
    meta: { date: appt.date, startTime: appt.startTime, status: appt.status },
  };
  const why = reason ? ` Reason: ${reason}` : '';
  if (!isTeacher) {
    await notifySafe(teacherId, {
      ...base,
      body: `${appt.parent?.name || 'The parent'} cancelled the meeting on ${when}.${why}`,
    });
  }
  if (!isParent) {
    await notifySafe(parentId, {
      ...base,
      body: `${appt.teacher?.name || 'The teacher'} cancelled your meeting on ${when}.${why}`,
    });
  }
  sync('cancelled', appt);
  return serialize(appt);
}

async function completeAppointment(req, id, note) {
  const { appt, role, isTeacher } = await loadForAction(req, id);
  if (!isTeacher && role !== 'admin') throw new ApiError(403, 'Only the teacher can mark a meeting done');
  if (appt.status !== 'approved') throw new ApiError(400, 'Only confirmed meetings can be marked done');
  appt.status = 'completed';
  if (note) appt.teacherNote = note;
  await appt.save();
  await appt.populate(POPULATE);
  sync('completed', appt);
  return serialize(appt);
}

/** Counts for badges: teacher pending requests / parent upcoming meetings. */
async function summary(req) {
  const role = assertRole(req, ['parent', 'teacher', 'admin']);
  const session = await activeSession();
  const today = todayYmd(session?.timezone);
  const mine = role === 'parent' ? { parent: req.user._id } : role === 'teacher' ? { teacher: req.user._id } : {};
  const [pending, upcoming] = await Promise.all([
    Appointment.countDocuments({ ...mine, status: 'pending', date: { $gte: today } }),
    Appointment.countDocuments({ ...mine, status: 'approved', date: { $gte: today } }),
  ]);
  return { pending, upcoming };
}

// ─── reminders (called by the scheduler) ─────────────────────────────────────

/** Remind both sides of confirmed meetings starting within the next hour. */
async function sendDueReminders() {
  const session = await activeSession();
  const tz = session?.timezone;
  const today = todayYmd(tz);
  const nowMin = minutesSinceMidnight(new Date(), tz);
  const rows = await Appointment.find({ date: today, status: 'approved', reminderSentAt: null });
  let sent = 0;
  for (const appt of rows) {
    const start = toMinutes(appt.startTime);
    if (start == null || start - nowMin > 60 || start < nowMin) continue;
    const { teacher: teacherId, parent: parentId } = appt;
    appt.reminderSentAt = new Date();
    await appt.save();
    await appt.populate(POPULATE);
    const at = formatWallClock(appt.startTime);
    const base = {
      type: 'appointment_reminder',
      title: 'Meeting reminder',
      path: PANEL_PATH,
      moduleKey: MODULE_KEY,
      resource: 'appointments',
      resourceId: String(appt._id),
    };
    await notifySafe(parentId, {
      ...base,
      body: `Your meeting with ${appt.teacher?.name || 'the teacher'} is today at ${at}.`,
    });
    await notifySafe(teacherId, {
      ...base,
      body: `Meeting with ${appt.parent?.name || 'a parent'} (${appt.student?.studentName || 'student'}) today at ${at}.`,
    });
    sent += 1;
  }
  return sent;
}

module.exports = {
  toMinutes,
  toHHMM,
  weekdayOfYmd,
  computeSlots,
  listTeachersForParent,
  slotsForParent,
  getAvailability,
  saveAvailability,
  myMeetingPlan,
  createAppointment,
  listAppointments,
  respond,
  rescheduleAppointment,
  cancelAppointment,
  completeAppointment,
  summary,
  sendDueReminders,
};
