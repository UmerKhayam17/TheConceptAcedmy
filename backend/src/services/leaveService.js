/**
 * Leave requests.
 *
 * Teachers and accountants ask for themselves, parents for their linked children. Admins are
 * notified and approve or decline; the applicant is notified of the answer. Approval marks the
 * days as Leave in attendance (services/leaveAttendance.js).
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const LeaveRequest = require('../models/LeaveRequest');
const Role = require('../models/Role');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const { hasModulePermission } = require('../modules/moduleUtils');
const { roleNameOf, linkedStudentIdsForParent, linkedStudentsForParent } = require('../utils/parentScope');
const { todayYmd } = require('../utils/schoolDay');
const { isSystemAdmin, isAdminRole } = require('../utils/systemAdmin');
const { createNotificationForUser, emitModuleSync } = require('./realtime/realtimeService');
const { schoolDaysFor, markLeave, unmarkLeave } = require('./leaveAttendance');

const MODULE_KEY = 'leave';
const PANEL_PATH = '/leave';
const FILE_DIR = path.join(__dirname, '../../uploads/leave');
const MAX_DAYS = 120;
const MAX_DAYS_BACK = 30;
const MAX_DAYS_AHEAD = 180;
const STAFF_APPLICANTS = ['teacher', 'accountant'];

const POPULATE = [
  { path: 'applicant', select: 'name phone profileImage role', populate: { path: 'role', select: 'name' } },
  {
    path: 'student',
    select: 'studentName rollNumber photoImage classId sectionId',
    populate: [
      { path: 'classId', select: 'className' },
      { path: 'sectionId', select: 'sectionName' },
    ],
  },
  { path: 'reviewedBy', select: 'name' },
];

function addDays(ymd, days) {
  const d = new Date(`${ymd}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const prettyDay = (ymd) =>
  new Date(`${ymd}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

const dateLabel = ({ startDate, endDate }) =>
  startDate === endDate ? prettyDay(startDate) : `${prettyDay(startDate)} to ${prettyDay(endDate)}`;

/** Only admins decide: the main admin always, others with the "approve" permission. */
function canDecide(user) {
  return isSystemAdmin(user) || (isAdminRole(user) && hasModulePermission(user, MODULE_KEY, 'approve'));
}

const canSeeAll = (user) => canDecide(user) || (isAdminRole(user) && hasModulePermission(user, MODULE_KEY, 'view'));

function assertCanDecide(req) {
  if (!canDecide(req.user)) throw new ApiError(403, 'Only an admin can answer leave requests');
}

/** What this user may see: everything (admin), own requests, or those of their children (parent). */
async function scopeFor(req) {
  if (canSeeAll(req.user)) return {};
  const role = roleNameOf(req).toLowerCase();
  if (role === 'parent') {
    return { $or: [{ applicant: req.user._id }, { student: { $in: await linkedStudentIdsForParent(req) } }] };
  }
  if (STAFF_APPLICANTS.includes(role)) return { applicant: req.user._id };
  throw new ApiError(403, 'You do not have access to leave requests');
}

function serialize(doc, req) {
  const { attachment, applicant, student, ...rest } = doc.toObject ? doc.toObject() : doc;
  return {
    ...rest,
    applicant: applicant && {
      _id: applicant._id,
      name: applicant.name,
      phone: applicant.phone || '',
      profileImage: applicant.profileImage || '',
      role: applicant.role?.name || '',
    },
    student: student && {
      _id: student._id,
      name: student.studentName,
      rollNumber: student.rollNumber || '',
      photo: student.photoImage || '',
      className: student.classId?.className || '',
      sectionName: student.sectionId?.sectionName || '',
    },
    dateLabel: dateLabel(rest),
    attachmentType: attachment ? (path.extname(attachment) === '.pdf' ? 'pdf' : 'image') : '',
    canCancel: rest.status === 'pending' && String(applicant?._id) === String(req.user._id),
  };
}

async function notifySafe(userId, doc) {
  try {
    await createNotificationForUser(userId, { path: PANEL_PATH, moduleKey: MODULE_KEY, resource: 'leaveRequests', ...doc });
  } catch (err) {
    console.error('[leave] notification failed:', err.message);
  }
}

async function notifyAdmins(doc) {
  const role = await Role.findOne({ name: 'admin' }).select('_id').lean();
  const admins = await User.find({ role: role?._id, isActive: true }).populate('role', 'name');
  await Promise.all(admins.filter(canDecide).map((u) => notifySafe(u._id, doc)));
}

const sync = (action, request) =>
  emitModuleSync(MODULE_KEY, 'leaveRequests', action, { id: String(request._id), status: request.status });

const syncAttendance = (id) => emitModuleSync('attendance', 'attendance', 'updated', { id: String(id) });

function assertDates({ startDate, endDate }) {
  const today = todayYmd();
  if (endDate < startDate) throw new ApiError(400, 'The last day must be on or after the first day');
  if (startDate < addDays(today, -MAX_DAYS_BACK)) {
    throw new ApiError(400, `Leave can start at most ${MAX_DAYS_BACK} days ago`);
  }
  if (endDate > addDays(today, MAX_DAYS_AHEAD)) {
    throw new ApiError(400, `Leave can be requested up to ${MAX_DAYS_AHEAD} days ahead`);
  }
  if (endDate > addDays(startDate, MAX_DAYS - 1)) {
    throw new ApiError(400, `One request can cover at most ${MAX_DAYS} days`);
  }
}

async function saveAttachment(file) {
  if (!file) return '';
  await fs.promises.mkdir(FILE_DIR, { recursive: true });
  const name = `${crypto.randomUUID()}${file.safeType.ext}`;
  await fs.promises.writeFile(path.join(FILE_DIR, name), file.buffer);
  return name;
}

async function createRequest(req, body, file) {
  const role = roleNameOf(req).toLowerCase();
  const { startDate, endDate, reason } = body;
  assertDates(body);

  const base = { applicant: req.user._id, startDate, endDate, reason };
  let personName = req.user.name;
  if (role === 'parent') {
    const kids = await linkedStudentsForParent(req, { select: '_id studentName' });
    const kid = kids.find((k) => String(k._id) === String(body.student || ''));
    if (!kid) throw new ApiError(400, 'Choose which child the leave is for');
    Object.assign(base, { kind: 'student', student: kid._id });
    personName = kid.studentName;
  } else if (STAFF_APPLICANTS.includes(role)) {
    base.kind = 'staff';
  } else {
    throw new ApiError(403, 'Only teachers, accountants and parents can apply for leave');
  }

  const clash = await LeaveRequest.findOne({
    ...(base.kind === 'student' ? { student: base.student } : { applicant: base.applicant, kind: 'staff' }),
    status: { $in: ['pending', 'approved'] },
    startDate: { $lte: endDate },
    endDate: { $gte: startDate },
  }).lean();
  if (clash) {
    throw new ApiError(409, `There is already a request for these days: ${dateLabel(clash)} (${clash.status === 'pending' ? 'waiting for an answer' : 'approved'})`);
  }

  base.schoolDays = (await schoolDaysFor(base)).length;
  if (!base.schoolDays) throw new ApiError(400, 'These days are already off, so no leave is needed');

  const attachment = await saveAttachment(file);
  let request;
  try {
    request = await LeaveRequest.create({ ...base, attachment });
  } catch (err) {
    if (attachment) await fs.promises.rm(path.join(FILE_DIR, attachment), { force: true });
    throw err;
  }
  await request.populate(POPULATE);

  await notifyAdmins({
    type: 'leave_requested',
    title: `Leave request: ${personName}`,
    body: `${dateLabel(request)}${base.kind === 'student' ? ` (from ${req.user.name})` : ''}: ${reason}`.slice(0, 300),
    resourceId: String(request._id),
  });
  sync('created', request);
  return serialize(request, req);
}

async function listRequests(req) {
  const rows = await LeaveRequest.find(await scopeFor(req)).sort({ createdAt: -1 }).limit(5000).populate(POPULATE).lean();
  return rows.map((r) => serialize(r, req));
}

/** Moves a request to a new status only if it is still in `from`, so two admins cannot both answer. */
async function claim(id, from, set) {
  const request = await LeaveRequest.findOneAndUpdate({ _id: id, status: from }, { $set: set }, { new: true });
  if (request) return request;
  const current = await LeaveRequest.findById(id).select('status').lean();
  if (!current) throw new ApiError(404, 'Leave request not found');
  throw new ApiError(409, `This request is already ${current.status}`);
}

async function notifyApplicant(request, type, title, text) {
  const who = request.student ? `${request.student.studentName}'s leave` : 'Your leave';
  await notifySafe(request.applicant._id, {
    type,
    title,
    body: `${who} for ${dateLabel(request)} was ${text}.${request.adminNote ? ` Note: ${request.adminNote}` : ''}`,
    resourceId: String(request._id),
    meta: {
      status: request.status,
      ...(request.student ? { studentId: String(request.student._id), studentName: request.student.studentName } : {}),
    },
  });
}

async function approve(req, id, note) {
  assertCanDecide(req);
  const review = { adminNote: note || '', reviewedBy: req.user._id, reviewedAt: new Date() };
  const request = await claim(id, 'pending', { ...review, status: 'approved' });
  try {
    request.markedDays = await markLeave(request, req.user._id);
    await request.save();
  } catch (err) {
    // Attendance could not be marked: leave the request open so it can be approved again.
    await unmarkLeave(request, req.user._id).catch(() => {});
    await LeaveRequest.updateOne({ _id: id }, { $set: { status: 'pending', markedDays: [] } });
    throw err;
  }
  await request.populate(POPULATE);
  await notifyApplicant(request, 'leave_approved', 'Leave approved', 'approved');
  sync('approved', request);
  syncAttendance(id);
  return serialize(request, req);
}

async function reject(req, id, note) {
  assertCanDecide(req);
  const review = { adminNote: note || '', reviewedBy: req.user._id, reviewedAt: new Date() };
  const request = await claim(id, 'pending', { ...review, status: 'rejected' });
  await request.populate(POPULATE);
  await notifyApplicant(request, 'leave_rejected', 'Leave not approved', 'not approved');
  sync('rejected', request);
  return serialize(request, req);
}

/** The applicant withdraws a waiting request, or an admin cancels an approved leave. */
async function cancel(req, id, note) {
  const current = await LeaveRequest.findById(id).select('applicant status').lean();
  if (!current) throw new ApiError(404, 'Leave request not found');
  const own = String(current.applicant) === String(req.user._id);

  if (own && !canDecide(req.user)) {
    if (current.status === 'approved') {
      throw new ApiError(400, 'This leave is already approved. Please ask the admin to cancel it');
    }
    const request = await claim(id, 'pending', { status: 'cancelled' });
    await request.populate(POPULATE);
    sync('cancelled', request);
    return serialize(request, req);
  }

  assertCanDecide(req);
  const request = await claim(id, 'approved', {
    status: 'cancelled',
    adminNote: note || '',
    reviewedBy: req.user._id,
    reviewedAt: new Date(),
  });
  await unmarkLeave(request, req.user._id);
  request.markedDays = [];
  await request.save();
  await request.populate(POPULATE);
  await notifyApplicant(request, 'leave_cancelled', 'Leave cancelled', 'cancelled by the admin');
  sync('cancelled', request);
  syncAttendance(id);
  return serialize(request, req);
}

/** Full path of the attached file, only for people who may see the request. */
async function attachmentPath(req, id) {
  const request = await LeaveRequest.findOne({ $and: [{ _id: id }, await scopeFor(req)] }).select('attachment').lean();
  const file = request?.attachment && path.join(FILE_DIR, path.basename(request.attachment));
  if (!file || !fs.existsSync(file)) throw new ApiError(404, 'Attachment not found');
  return file;
}

/** Same answer for several waiting requests. One that cannot be answered does not stop the others. */
async function answerMany(req, { ids, action, note }) {
  assertCanDecide(req);
  const answer = action === 'approve' ? approve : reject;
  const done = [];
  const failed = [];
  for (const id of ids) {
    try {
      done.push(await answer(req, id, note));
    } catch (err) {
      if (!(err instanceof ApiError)) console.error('[leave] bulk answer failed', id, err);
      failed.push({ id, message: err instanceof ApiError ? err.message : 'Could not be saved, please try again' });
    }
  }
  return { done: done.length, markedDays: done.reduce((n, r) => n + r.markedDays.length, 0), failed };
}

module.exports = { createRequest, listRequests, approve, reject, answerMany, cancel, attachmentPath };
