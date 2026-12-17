const AcademyStudent = require('../models/academy/AcademyStudent');
const ApiError = require('../utils/ApiError');

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function roleNameOf(req) {
  return String(req.user?.roleDoc?.name || req.user?.role?.name || req.user?.role || '');
}

function isParentRole(req) {
  return roleNameOf(req).toLowerCase() === 'parent';
}

/** Active / pending_fee student ObjectIds linked to a parent via guardianEmail or student phone. */
async function linkedStudentIdsForParent(req) {
  const rows = await linkedStudentsForParent(req, { select: '_id' });
  return rows.map((s) => s._id);
}

/**
 * Linked academy students for the authenticated parent.
 * @param {{ select?: string, includeInactive?: boolean }} [opts]
 */
async function linkedStudentsForParent(req, opts = {}) {
  const email = String(req.user?.email || '').trim();
  const phone = String(req.user?.phone || '').trim();
  const or = [];
  if (email && !email.endsWith('@parent.local') && !email.endsWith('@parent.temp')) {
    or.push({ guardianEmail: { $regex: `^${escapeRegExp(email)}$`, $options: 'i' } });
  }
  if (phone && phone !== 'N/A') {
    or.push({ phone });
  }
  if (!or.length) return [];

  const filter = { $or: or };
  if (!opts.includeInactive) {
    filter.status = { $in: ['active', 'pending_fee'] };
  }

  return AcademyStudent.find(filter)
    .select(opts.select || '_id classId sectionId status')
    .lean();
}

async function assertParentOwnsStudent(req, studentId) {
  if (!isParentRole(req)) return;
  if (!studentId) throw new ApiError(403, 'Access denied');
  const ids = await linkedStudentIdsForParent(req);
  if (!ids.some((id) => String(id) === String(studentId))) {
    throw new ApiError(403, 'Access denied');
  }
}

/** Parents may only view timetables for sections their linked children belong to. */
async function assertParentCanAccessSection(req, sectionId) {
  if (!isParentRole(req)) return;
  if (!sectionId) throw new ApiError(403, 'Access denied');
  const kids = await linkedStudentsForParent(req, { select: 'sectionId' });
  const ok = kids.some((s) => s.sectionId && String(s.sectionId) === String(sectionId));
  if (!ok) throw new ApiError(403, 'Access denied');
}

function assertNotParent(req, message = 'Parents cannot perform this action') {
  if (isParentRole(req)) {
    throw new ApiError(403, message);
  }
}

/**
 * New-enrolment history rule (parents only): a child who joins on/after this date sees
 * class-wide items (class tests, date sheet papers, announcements) only from their
 * enrolment day onward. Children enrolled before it are unaffected (many existing records
 * were created long after the child actually joined). Override with PARENT_HISTORY_FROM.
 */
const ENROLMENT_RULE_START = new Date(process.env.PARENT_HISTORY_FROM || '2026-12-17T00:00:00Z');

function startOfDay(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

/** Per linked child: class, section and "show from" date (null = no limit). */
async function parentEnrolmentWindows(req) {
  const kids = await linkedStudentsForParent(req, { select: 'classId sectionId enrolledAt' });
  return kids.map((k) => {
    const at = k.enrolledAt ? new Date(k.enrolledAt) : null;
    return {
      classId: String(k.classId || ''),
      sectionId: String(k.sectionId || ''),
      from: at && !Number.isNaN(at.getTime()) && at >= ENROLMENT_RULE_START ? startOfDay(at) : null,
    };
  });
}

/**
 * Earliest date to show for an item of this class/section (null = show everything).
 * Several children in the same class → the earliest enrolled one decides.
 */
function visibleFromFor(windows, classId, sectionId) {
  const cid = String(classId || '');
  const sid = String(sectionId || '');
  const match = (windows || []).filter((w) => w.classId === cid && (!sid || !w.sectionId || w.sectionId === sid));
  if (!match.length || match.some((w) => !w.from)) return null;
  return new Date(Math.min(...match.map((w) => w.from.getTime())));
}

/** For items not tied to one class (e.g. school-wide notices): earliest child decides. */
function earliestVisibleFrom(windows) {
  if (!windows || !windows.length || windows.some((w) => !w.from)) return null;
  return new Date(Math.min(...windows.map((w) => w.from.getTime())));
}

module.exports = {
  parentEnrolmentWindows,
  visibleFromFor,
  earliestVisibleFrom,
  roleNameOf,
  isParentRole,
  linkedStudentIdsForParent,
  linkedStudentsForParent,
  assertParentOwnsStudent,
  assertParentCanAccessSection,
  assertNotParent,
  escapeRegExp,
};
