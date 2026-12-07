/**
 * Extra data for the salary detail page and printable pay slip:
 *  - fixed-pay salary divided across the classes the teacher teaches
 *  - the teacher's attendance for the voucher month (class periods + daily marks)
 */

const Session = require('../../models/Session');
const AcademyStudent = require('../../models/academy/AcademyStudent');
const staffPeriodAttendanceService = require('../staffPeriodAttendanceService');
const staffAttendanceService = require('../staffAttendanceService');
const { todayYmd } = require('../../utils/schoolDay');
const { roundMoney, loadTeacherTeachingCombos } = require('./percentageSalaryCalculator');
const { sortStudentsByRollAsc } = require('../../utils/academyStudentSort');

function pad2(n) {
  return String(n).padStart(2, '0');
}

function classKey(className, sectionName, subjectName) {
  return [className, sectionName, subjectName]
    .map((v) => String(v || '').trim().toLowerCase())
    .join('|');
}

function emptyCounts() {
  return { totalClasses: 0, present: 0, late: 0, absent: 0, leave: 0, left_early: 0 };
}

/** Classes the teacher did not take (left_early = admin confirmed they left before it). */
const MISSED_STATUSES = new Set(['absent', 'leave', 'left_early']);

function percentOf(counts) {
  if (!counts.totalClasses) return 0;
  return Math.round(((counts.present + counts.late) / counts.totalClasses) * 1000) / 10;
}

/** Session covering the voucher month, else the active one. */
async function sessionForMonth(month, year) {
  const monthStart = new Date(year, month - 1, 1);
  const monthEnd = new Date(year, month, 0, 23, 59, 59);
  const covering = await Session.findOne({
    startDate: { $lte: monthEnd },
    endDate: { $gte: monthStart },
  })
    .sort({ isActive: -1, startDate: -1 })
    .select('name')
    .lean();
  if (covering) return covering;
  return Session.findOne({ isActive: true }).select('name').lean();
}

/**
 * One status per school day from that day's class marks, so teachers get a
 * "Full day" row like other staff:
 * present = took at least one class on time · late = only late classes ·
 * leave = every class on leave · absent = otherwise (no class taken).
 */
function summarizeDays(byDay) {
  const out = { totalClasses: 0, present: 0, late: 0, absent: 0, leave: 0, left_early: 0 };
  for (const d of byDay.values()) {
    if (!d.totalClasses) continue;
    out.totalClasses += 1;
    if (d.present > 0) out.present += 1;
    else if (d.late > 0) out.late += 1;
    else if (d.leave === d.totalClasses) out.leave += 1;
    else out.absent += 1;
  }
  return { ...out, attendancePercent: percentOf(out) };
}

/**
 * Same aggregation used for one slip or bulk slips — keeps leave / class totals identical.
 * `teacher` is one entry from staffPeriodAttendanceService.listMonth (or undefined).
 */
function shapeClassesFromTeacher(teacher, sessionName) {
  const today = todayYmd();
  const pastPeriods = (teacher?.periods || []).filter((p) => !p.day || p.day <= today);
  // Extra / make-up / cover classes are kept out of the attendance tables;
  // the ones actually taken are paid on top at the per-class rate.
  const extraTaken = pastPeriods.filter(
    (p) => p.isExtra && (p.status === 'present' || p.status === 'late')
  ).length;
  const periods = pastPeriods.filter((p) => !p.isExtra);

  const summary = emptyCounts();
  const byClass = new Map();
  const daysWithClasses = new Set();
  const daysAbsent = new Map();
  /** day → { total, missed } periods, to find days with no class attended at all. */
  const perDay = new Map();
  /** day → status counts, for the day-wise attendance table on the slip. */
  const byDay = new Map();

  for (const p of periods) {
    const status = p.status;
    summary.totalClasses += 1;
    if (summary[status] != null) summary[status] += 1;
    daysWithClasses.add(p.day);
    const dayCount = perDay.get(p.day) || { total: 0, missed: 0 };
    dayCount.total += 1;
    if (MISSED_STATUSES.has(status)) dayCount.missed += 1;
    perDay.set(p.day, dayCount);

    if (p.day) {
      let dayRow = byDay.get(p.day);
      if (!dayRow) {
        dayRow = { day: p.day, weekday: p.weekday || '', ...emptyCounts() };
        byDay.set(p.day, dayRow);
      }
      dayRow.totalClasses += 1;
      if (dayRow[status] != null) dayRow[status] += 1;
    }

    const entries = p.classes?.length
      ? p.classes
      : [{ className: p.classLabel, sectionName: p.sectionLabel, subjectName: p.subjectLabel }];
    for (const c of entries) {
      const key = classKey(c.className, c.sectionName, c.subjectName);
      let row = byClass.get(key);
      if (!row) {
        row = {
          className: c.className || (p.attendanceType === 'daily' ? 'Full day' : ''),
          sectionName: c.sectionName || '',
          subjectName: c.subjectName || '',
          ...emptyCounts(),
        };
        byClass.set(key, row);
      }
      row.totalClasses += 1;
      if (row[status] != null) row[status] += 1;
    }

    if (MISSED_STATUSES.has(status)) {
      const list = daysAbsent.get(p.day) || [];
      list.push({ status, label: p.label || '', classLabel: p.classLabel || '' });
      daysAbsent.set(p.day, list);
    }
  }

  return {
    sessionName: sessionName || '',
    attendanceType: teacher?.attendanceType || 'class',
    workingDaysCount: daysWithClasses.size,
    // Full leave = every scheduled period that day was absent / leave / left early.
    fullLeaveDays: [...perDay.values()].filter((d) => d.total > 0 && d.missed === d.total).length,
    // Per-class salary basis: salary ÷ monthTotalClasses, minus missedClasses × that rate.
    monthTotalClasses: Number(teacher?.monthScheduledClasses) || summary.totalClasses,
    takenClasses: summary.present + summary.late,
    missedClasses: summary.absent + summary.leave + summary.left_early,
    extraClassesTaken: extraTaken,
    summary: { ...summary, attendancePercent: percentOf(summary) },
    byClass: [...byClass.values()].map((row) => ({ ...row, attendancePercent: percentOf(row) })),
    byDay: [...byDay.values()]
      .sort((a, b) => a.day.localeCompare(b.day))
      .map((row) => ({ ...row, attendancePercent: percentOf(row) })),
    daySummary: summarizeDays(byDay),
    exceptions: [...daysAbsent.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([day, items]) => ({ day, items })),
  };
}

function emptyDailyCounts() {
  return { present: 0, late: 0, absent: 0, half_day: 0, leave: 0 };
}

function countDailyRows(rows) {
  const counts = emptyDailyCounts();
  (rows || []).forEach((r) => {
    if (counts[r.status] != null) counts[r.status] += 1;
  });
  return { totalDays: (rows || []).length, ...counts };
}

/**
 * Class-period attendance (from the published timetable) for one teacher and month.
 * Days after today are left out so a current-month slip does not count future classes.
 */
async function periodAttendance(staffId, month, year) {
  const session = await sessionForMonth(month, year);
  if (!session?._id) return null;

  const data = await staffPeriodAttendanceService.listMonth({
    sessionId: String(session._id),
    month,
    year,
    userId: String(staffId),
  });
  const teacher = (data.teachers || []).find((t) => t.userId === String(staffId));
  return shapeClassesFromTeacher(teacher, data.sessionName || session.name || '');
}

/** Daily check-in marks (AI camera / manual) for the month. */
async function dailyAttendance(staffId, month, year) {
  const rows = await staffAttendanceService.listForUser(staffId, { month, year });
  return countDailyRows(rows);
}

/**
 * One listMonth + one daily query per calendar month, then shape per staff.
 * Same numbers as calling buildSalaryAttendance() once per person — far fewer DB hits.
 */
async function buildSalaryAttendanceForMany(pairs, options = {}) {
  const result = new Map();
  const byMonth = new Map();
  for (const p of pairs || []) {
    if (!p?.staffId || !p.month || !p.year) continue;
    const key = `${p.year}-${Number(p.month)}`;
    if (!byMonth.has(key)) {
      byMonth.set(key, { month: Number(p.month), year: Number(p.year), staffIds: new Set() });
    }
    byMonth.get(key).staffIds.add(String(p.staffId));
  }

  for (const { month, year, staffIds } of byMonth.values()) {
    const ids = [...staffIds];
    const periodKey = `${year}-${pad2(month)}`;
    let classesByStaff = new Map();
    try {
      const session = await sessionForMonth(month, year);
      if (session?._id) {
        const data = await staffPeriodAttendanceService.listMonth({
          sessionId: String(session._id),
          month,
          year,
        });
        const teacherById = new Map(
          (data.teachers || []).map((t) => [String(t.userId), t])
        );
        const sessionName = data.sessionName || session.name || '';
        for (const id of ids) {
          classesByStaff.set(id, shapeClassesFromTeacher(teacherById.get(id), sessionName));
        }
      } else {
        for (const id of ids) classesByStaff.set(id, null);
      }
    } catch (err) {
      console.error('[salary] Could not load period attendance (bulk):', err?.message || err);
      classesByStaff = new Map(ids.map((id) => [id, null]));
    }

    let dailyByStaff = new Map();
    if (!options.skipDaily) {
      try {
        const { records } = await staffAttendanceService.listByMonth({ month, year });
        const rowsByUser = new Map(ids.map((id) => [id, []]));
        for (const row of records || []) {
          const uid = String(row.userId?._id || row.userId || '');
          if (!rowsByUser.has(uid)) continue;
          rowsByUser.get(uid).push(row);
        }
        for (const id of ids) {
          dailyByStaff.set(id, countDailyRows(rowsByUser.get(id) || []));
        }
      } catch (err) {
        console.error('[salary] Could not load daily attendance (bulk):', err?.message || err);
        dailyByStaff = new Map(ids.map((id) => [id, null]));
      }
    }

    for (const id of ids) {
      result.set(`${id}|${periodKey}`, {
        period: periodKey,
        classes: classesByStaff.get(id) ?? null,
        daily: options.skipDaily ? null : dailyByStaff.get(id) ?? null,
      });
    }
  }

  return result;
}

async function buildSalaryAttendance(staffId, month, year, options = {}) {
  const result = {
    period: `${year}-${pad2(month)}`,
    classes: null,
    daily: null,
  };
  try {
    result.classes = await periodAttendance(staffId, month, year);
  } catch (err) {
    console.error('[salary] Could not load period attendance:', err?.message || err);
  }
  if (!options.skipDaily) {
    try {
      result.daily = await dailyAttendance(staffId, month, year);
    } catch (err) {
      console.error('[salary] Could not load daily attendance:', err?.message || err);
    }
  }
  return result;
}

/**
 * Split a fixed salary across the teacher's classes.
 * Weight = class periods scheduled this month (from attendance); equal split when none.
 * Rounding remainder goes on the last line so the lines add up to the voucher amount.
 */
async function buildFixedClassAllocation(staffId, amount, attendance, options = {}) {
  const total = Number(amount) || 0;
  const skipStudents = Boolean(options.skipStudents);
  const combos = await loadTeacherTeachingCombos(staffId);
  const lines = [];

  for (const c of combos) {
    const subj = c.subject;
    if (!subj || !subj.subjectName || subj.status === 'inactive') continue;
    const sectionId = c.section?._id || c.section;
    let students = [];
    if (!skipStudents && sectionId) {
      // eslint-disable-next-line no-await-in-loop
      students = sortStudentsByRollAsc(
        await AcademyStudent.find({
          sectionId,
          status: 'active',
          selectedSubjects: subj._id,
        })
          .select('studentName rollNumber studentId registrationNumber')
          .lean()
      );
    }
    lines.push({
      subjectId: subj._id,
      subjectName: subj.subjectName,
      className: c.class?.className || '',
      sectionName: c.section?.sectionName || '',
      studentCount: students.length,
      periods: 0,
      students: students.map((st) => ({
        studentId: st._id,
        studentName: st.studentName || '—',
        rollNumber: st.rollNumber || st.studentId || st.registrationNumber || '',
      })),
    });
  }
  if (!lines.length) return { basis: 'none', lines: [] };

  const periodsByKey = new Map(
    (attendance?.classes?.byClass || []).map((r) => [
      classKey(r.className, r.sectionName, r.subjectName),
      r.totalClasses,
    ])
  );
  lines.forEach((l) => {
    l.periods = periodsByKey.get(classKey(l.className, l.sectionName, l.subjectName)) || 0;
  });
  const totalPeriods = lines.reduce((s, l) => s + l.periods, 0);
  const basis = totalPeriods > 0 ? 'periods' : 'equal';

  let allocated = 0;
  lines.forEach((l, idx) => {
    const share = basis === 'periods' ? l.periods / totalPeriods : 1 / lines.length;
    l.sharePercent = Math.round(share * 10000) / 100;
    l.salary =
      idx === lines.length - 1 ? roundMoney(total - allocated) : roundMoney(total * share);
    allocated = roundMoney(allocated + l.salary);
  });

  return { basis, lines };
}

/**
 * Attendance-based pay adjustment for one voucher — the single source of truth used when
 * saving vouchers and when printing slips.
 *  - Teachers (class-wise attendance): per class = salary ÷ classes in the full month;
 *    deduction = missed classes × per class; extra/make-up/cover classes taken are paid
 *    at the same rate.
 *  - Other staff (daily attendance): deduction = full leave days × (salary ÷ days in month).
 */
function computeAttendanceAdjustment(baseAmount, attendance, month, year) {
  const base = Number(baseAmount) || 0;
  const att = attendance?.classes;
  const daily = attendance?.daily;
  const r2 = (n) => Math.round(n * 100) / 100;

  if (att && att.attendanceType !== 'daily' && Number(att.monthTotalClasses) > 0) {
    const monthClasses = Number(att.monthTotalClasses);
    const missed = Number(att.missedClasses) || 0;
    const extra = Number(att.extraClassesTaken) || 0;
    const perClass = base / monthClasses;
    return {
      basis: 'class',
      deduction: Math.min(base, Math.round(missed * perClass)),
      extraPay: Math.round(extra * perClass),
      monthClasses,
      missedClasses: missed,
      takenClasses: Number(att.takenClasses) || 0,
      extraClasses: extra,
      perClass: r2(perClass),
    };
  }

  const fullLeaves = att?.fullLeaveDays ?? (daily ? (daily.absent || 0) + (daily.leave || 0) : 0);
  const daysInMonth = new Date(year, month, 0).getDate() || 30;
  const perDay = Math.round(base / daysInMonth);
  return {
    basis: 'day',
    deduction: Math.min(base, fullLeaves * perDay),
    extraPay: 0,
    fullLeaveDays: fullLeaves,
    daysInMonth,
    perDay,
  };
}

module.exports = {
  computeAttendanceAdjustment,
  buildSalaryAttendance,
  buildSalaryAttendanceForMany,
  buildFixedClassAllocation,
};
