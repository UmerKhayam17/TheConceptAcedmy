const ApiError = require('../../utils/ApiError');
const User = require('../../models/User');
const Role = require('../../models/Role');
const AcademySalaryRecord = require('../../models/academy/AcademySalaryRecord');
const AcademySubject = require('../../models/academy/AcademySubject');
const { populateCreatedBy } = require('../../utils/createdBy');
const { STAFF_ROLE_NAMES } = require('../../config/staffRoles');
const { calculateTeacherPercentageSalary } = require('./percentageSalaryCalculator');
const {
  computeAttendanceAdjustment,
  buildSalaryAttendance,
  buildSalaryAttendanceForMany,
  buildFixedClassAllocation,
} = require('./salarySlipDetails');
const advanceService = require('./staffAdvanceService');

/**
 * Fill missing tuitionSharePercent on stored breakdown lines from live subject docs
 * (vouchers generated before that field existed). Returns plain objects for JSON.
 */
async function enrichBreakdownWithSubjectShares(records) {
  const list = (Array.isArray(records) ? records : []).map((rec) =>
    typeof rec?.toObject === 'function' ? rec.toObject() : rec
  );
  const needIds = new Set();
  for (const rec of list) {
    for (const line of rec.calculationBreakdown || []) {
      if (line?.subjectId && !(Number(line.tuitionSharePercent) > 0)) {
        needIds.add(String(line.subjectId));
      }
    }
  }
  if (!needIds.size) return list;

  const subjects = await AcademySubject.find({ _id: { $in: [...needIds] } })
    .select('tuitionSharePercent')
    .lean();
  const shareById = new Map(
    subjects.map((s) => [String(s._id), Number(s.tuitionSharePercent) || 0])
  );

  for (const rec of list) {
    const lines = rec.calculationBreakdown;
    if (!lines?.length) continue;
    for (const line of lines) {
      if (Number(line.tuitionSharePercent) > 0) continue;
      const share = shareById.get(String(line.subjectId));
      if (share != null) {
        line.tuitionSharePercent = share;
      }
    }
  }
  return list;
}

function voucherNumber(userDoc, month, year) {
  const code = userDoc._id.toString().slice(-6).toUpperCase();
  return `SAL-${code}-${year}${String(month).padStart(2, '0')}`;
}

function staffPayType(member) {
  return member.payType === 'percentage' ? 'percentage' : 'fixed';
}

function staffHasPayroll(member) {
  if (staffPayType(member) === 'percentage') {
    // Teacher cut % is set on the staff user when creating/editing them.
    return Number(member.salaryPercentage || 0) > 0;
  }
  return Number(member.salary || 0) > 0;
}

async function staffRoleIds() {
  const roles = await Role.find({ name: { $in: STAFF_ROLE_NAMES } }).select('_id');
  return roles.map((r) => r._id);
}

async function buildSalaryQuery({ staffId, status, month, year, roleName }) {
  const q = {};
  if (status) q.status = status;
  if (month) q.month = Number(month);
  if (year) q.year = Number(year);
  if (staffId) {
    q.staffId = staffId;
    return q;
  }
  if (roleName) {
    const role = await Role.findOne({ name: roleName });
    if (!role) return { staffId: { $in: [] } };
    const users = await User.find({ role: role._id, isActive: true }).select('_id');
    q.staffId = { $in: users.map((u) => u._id) };
    return q;
  }
  const roleIds = await staffRoleIds();
  const users = await User.find({ role: { $in: roleIds }, isActive: true }).select('_id');
  q.staffId = { $in: users.map((u) => u._id) };
  return q;
}

async function listSalaryRecords({
  page = 1,
  limit = 20,
  staffId,
  status,
  month,
  year,
  roleName,
  search,
}) {
  let q = await buildSalaryQuery({ staffId, status, month, year, roleName });
  const s = String(search || '').trim();
  if (s) {
    const escaped = s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const rx = { $regex: escaped, $options: 'i' };
    const users = await User.find({
      $or: [{ name: rx }, { email: rx }, { phone: rx }, { designation: rx }],
    }).select('_id');
    q = {
      $and: [
        q,
        {
          $or: [
            { staffId: { $in: users.map((u) => u._id) } },
            { voucherNumber: rx },
            { notes: rx },
          ],
        },
      ],
    };
  }
  const skip = (Math.max(1, page) - 1) * Math.min(100, Math.max(1, limit));
  const perPage = Math.min(100, Math.max(1, limit));

  const pageQuery = () =>
    populateCreatedBy(
      AcademySalaryRecord.find(q)
        .populate({
          path: 'staffId',
          select: 'name email phone salary payType salaryPercentage profileImage designation canLogin',
          populate: { path: 'role', select: 'name' },
        })
        .sort({ year: -1, month: -1, createdAt: -1 })
        .skip(skip)
        .limit(perPage)
    );
  let [items, total] = await Promise.all([pageQuery(), AcademySalaryRecord.countDocuments(q)]);

  // Unpaid vouchers follow the latest attendance; reload the page if any changed
  // (advance deductions may have been re-planned too).
  if (await refreshAttendanceOnRecords(items)) items = await pageQuery();

  const enrichedItems = await enrichBreakdownWithSubjectShares(items);

  return {
    items: enrichedItems,
    pagination: {
      page: Math.max(1, page),
      limit: perPage,
      total,
      pages: Math.ceil(total / perPage) || 1,
    },
  };
}

async function resolvePercentagePayload(member, month) {
  const staffPct = Number(member.salaryPercentage || 0);
  const calc = await calculateTeacherPercentageSalary(member._id, member, { month });
  const notes =
    calc.amount > 0
      ? `Auto: monthly tuition only × subject share × teacher ${staffPct}% (${calc.breakdown.length} subject pool${
          calc.breakdown.length === 1 ? '' : 's'
        }). Admission fee excluded.`
      : staffPct > 0
        ? `Percentage pay (${staffPct}%). No monthly tuition pool yet — enter amount before marking paid.`
        : 'Percentage pay. Set teacher % on the staff profile, then recalculate.';

  return {
    amount: calc.amount,
    salaryPercentage: staffPct,
    calculationSource: calc.amount > 0 ? 'tuition_pool' : 'manual',
    calculationBreakdown: calc.breakdown,
    notes,
  };
}

function staffIdOf(record) {
  const s = record?.staffId;
  return s && typeof s === 'object' && s._id ? s._id : s;
}

/** Contract salary before attendance (older vouchers only have `amount`). */
function baseOf(record) {
  return record.baseAmount != null ? Number(record.baseAmount) || 0 : Number(record.amount) || 0;
}

/**
 * Put the attendance deduction / extra-class pay on a pending voucher (amount is
 * recomputed on save). Returns true when anything changed. Paid / cancelled vouchers
 * are never touched.
 */
function applyAttendanceToRecord(record, attendance) {
  if (record.status !== 'pending') return false;
  if (record.baseAmount == null) record.baseAmount = Number(record.amount) || 0;
  const adj = computeAttendanceAdjustment(record.baseAmount, attendance, record.month, record.year);
  const changed =
    Number(record.attendanceDeduction || 0) !== adj.deduction ||
    Number(record.extraClassPay || 0) !== adj.extraPay ||
    JSON.stringify(record.attendanceAdjustment || null) !== JSON.stringify(adj) ||
    Number(record.amount) !== Math.max(0, Math.round((record.baseAmount - adj.deduction + adj.extraPay) * 100) / 100);
  if (!changed) return false;
  record.attendanceDeduction = adj.deduction;
  record.extraClassPay = adj.extraPay;
  record.attendanceAdjustment = adj;
  if (typeof record.markModified === 'function') record.markModified('attendanceAdjustment');
  return true;
}

/**
 * Refresh attendance pay on pending voucher documents (one attendance query per month).
 * Saves changed vouchers and re-plans advance deductions (their cap is the payable amount).
 * Errors are logged — a failed refresh never blocks the caller.
 */
async function refreshAttendanceOnRecords(records) {
  const pending = (records || []).filter((r) => r && r.status === 'pending' && staffIdOf(r));
  if (!pending.length) return 0;
  try {
    const byKey = await buildSalaryAttendanceForMany(
      pending.map((r) => ({ staffId: staffIdOf(r), month: r.month, year: r.year }))
    );
    const touched = new Set();
    for (const rec of pending) {
      const key = `${staffIdOf(rec)}|${rec.year}-${String(rec.month).padStart(2, '0')}`;
      const attendance = byKey.get(key);
      if (!attendance) continue;
      if (applyAttendanceToRecord(rec, attendance)) {
        await rec.save();
        touched.add(String(staffIdOf(rec)));
      }
    }
    if (touched.size) await advanceService.safeRefreshStaff([...touched]);
    return touched.size;
  } catch (err) {
    console.error('[salary] Could not refresh attendance pay:', err?.message || err);
    return 0;
  }
}

async function generateMonthlySalaries({ month, year, roleName }, userId) {
  const roleIds = await staffRoleIds();
  const userQ = { isActive: true, role: { $in: roleIds } };
  if (roleName) {
    const role = await Role.findOne({ name: roleName });
    if (!role) throw new ApiError(400, 'Invalid role filter');
    userQ.role = role._id;
  }

  const staff = await User.find(userQ);
  const dueDate = new Date(year, month, 1);
  let created = 0;
  let skipped = 0;
  const createdFor = [];
  const createdRecords = [];

  for (const member of staff) {
    if (!staffHasPayroll(member)) {
      skipped += 1;
      continue;
    }

    const payType = staffPayType(member);
    let amount = 0;
    let pct = Number(member.salaryPercentage || 0);
    let notes;
    let calculationSource = 'fixed';
    let calculationBreakdown = [];

    if (payType === 'fixed') {
      amount = Number(member.salary || 0);
      if (amount <= 0) {
        skipped += 1;
        continue;
      }
    } else {
      const resolved = await resolvePercentagePayload(member, month);
      amount = resolved.amount;
      pct = resolved.salaryPercentage;
      notes = resolved.notes;
      calculationSource = resolved.calculationSource;
      calculationBreakdown = resolved.calculationBreakdown;
    }

    const exists = await AcademySalaryRecord.findOne({
      staffId: member._id,
      month,
      year,
    });
    if (exists) {
      skipped += 1;
      continue;
    }
    const createdRec = await AcademySalaryRecord.create({
      staffId: member._id,
      month,
      year,
      amount,
      baseAmount: amount,
      payType,
      salaryPercentage: payType === 'percentage' ? pct : 0,
      calculationSource: payType === 'percentage' ? calculationSource : 'fixed',
      calculationBreakdown: payType === 'percentage' ? calculationBreakdown : [],
      status: 'pending',
      dueDate,
      voucherNumber: voucherNumber(member, month, year),
      notes,
      createdBy: userId,
      recordedBy: userId,
    });
    created += 1;
    createdFor.push(member._id);
    createdRecords.push(createdRec);
  }

  // Attendance deduction / extra-class pay, then plan advance / loan deductions.
  await refreshAttendanceOnRecords(createdRecords);
  await advanceService.safeRefreshStaff(createdFor);

  return { created, skipped };
}

/**
 * Recompute unpaid (pending) percentage vouchers from current tuition / subject weights.
 * Paid / cancelled vouchers are left unchanged.
 * @param {{ month?: number, year?: number, roleName?: string }} filters — omit month/year to refresh all unpaid.
 */
async function recalculatePercentageSalaries({ month, year, roleName } = {}, userId) {
  const q = await buildSalaryQuery({
    month: month || undefined,
    year: year || undefined,
    roleName,
    status: 'pending',
  });
  q.payType = 'percentage';
  const records = await AcademySalaryRecord.find(q);
  let updated = 0;
  let skipped = 0;
  const touched = new Set();

  for (const record of records) {
    const member = await User.findById(record.staffId);
    if (!member) {
      skipped += 1;
      continue;
    }
    const resolved = await resolvePercentagePayload(member, record.month);
    record.baseAmount = resolved.amount;
    record.salaryPercentage = resolved.salaryPercentage;
    record.calculationSource = resolved.calculationSource;
    record.calculationBreakdown = resolved.calculationBreakdown;
    record.notes = resolved.notes;
    if (userId) record.recordedBy = userId;
    await record.save();
    updated += 1;
    touched.add(String(record.staffId));
  }

  // New base salary → per-class / per-day rate changes too.
  await refreshAttendanceOnRecords(records.filter((r) => touched.has(String(r.staffId))));
  // Amounts changed → deduction caps may change too.
  await advanceService.safeRefreshStaff([...touched]);

  return { updated, skipped };
}

/** After subject weight changes — refresh every unpaid percentage salary voucher. */
async function recalculateUnpaidPercentageSalariesAfterWeightChange(userId) {
  return recalculatePercentageSalaries({}, userId);
}

/**
 * Fire-and-forget safe refresh of all unpaid percentage vouchers.
 * Used when student tuition / subjects / package change (any teacher pool may shift).
 */
async function safeRefreshUnpaidPercentageSalaries(userId, reason = 'tuition') {
  try {
    return await recalculatePercentageSalaries({}, userId);
  } catch (err) {
    console.error(`[salary] Failed unpaid percentage refresh (${reason}):`, err);
    return { updated: 0, skipped: 0, error: true };
  }
}

/** After a teacher's salaryPercentage changes — refresh only that teacher's unpaid vouchers. */
async function recalculateUnpaidPercentageSalariesForStaff(staffId, userId) {
  if (!staffId) return { updated: 0, skipped: 0 };
  const records = await AcademySalaryRecord.find({
    staffId,
    status: 'pending',
    payType: 'percentage',
  });
  let updated = 0;
  let skipped = 0;
  const member = await User.findById(staffId);
  if (!member) return { updated: 0, skipped: records.length };

  for (const record of records) {
    if (staffPayType(member) !== 'percentage' || !(Number(member.salaryPercentage) > 0)) {
      // Pay type no longer percentage — leave voucher; admin can cancel/edit manually.
      skipped += 1;
      continue;
    }
    const resolved = await resolvePercentagePayload(member, record.month);
    record.baseAmount = resolved.amount;
    record.salaryPercentage = resolved.salaryPercentage;
    record.calculationSource = resolved.calculationSource;
    record.calculationBreakdown = resolved.calculationBreakdown;
    record.notes = resolved.notes;
    if (userId) record.recordedBy = userId;
    await record.save();
    updated += 1;
  }

  if (updated) {
    await refreshAttendanceOnRecords(records);
    await advanceService.safeRefreshStaff(staffId);
  }

  return { updated, skipped };
}

/**
 * Refresh unpaid percentage vouchers for one or more teachers (assignment changes).
 * Errors are logged and do not fail the parent write.
 */
async function safeRefreshUnpaidPercentageSalariesForStaff(staffIds, userId, reason = 'assignment') {
  const unique = [
    ...new Set(
      (Array.isArray(staffIds) ? staffIds : [staffIds])
        .filter(Boolean)
        .map((id) => String(id))
    ),
  ];
  let updated = 0;
  let skipped = 0;
  for (const staffId of unique) {
    try {
      const result = await recalculateUnpaidPercentageSalariesForStaff(staffId, userId);
      updated += result.updated || 0;
      skipped += result.skipped || 0;
    } catch (err) {
      console.error(`[salary] Failed unpaid refresh for staff ${staffId} (${reason}):`, err);
      skipped += 1;
    }
  }
  return { updated, skipped, staffCount: unique.length };
}

async function recordSalaryPayment(id, { paymentMethod, notes, amount }, userId) {
  const record = await AcademySalaryRecord.findById(id).populate({
    path: 'staffId',
    select: 'name',
  });
  if (!record) throw new ApiError(404, 'Salary record not found');
  if (record.status === 'paid') throw new ApiError(400, 'Salary already paid');
  if (record.status === 'cancelled') throw new ApiError(400, 'Salary record cancelled');

  if (amount !== undefined && amount !== null && amount !== '') {
    const n = Number(amount);
    if (Number.isNaN(n) || n < 0) throw new ApiError(400, 'Invalid salary amount');
    // The entered amount is the salary before attendance (attendance is applied below).
    if (record.payType === 'percentage' && n !== baseOf(record)) {
      record.calculationSource = 'manual';
    }
    record.baseAmount = n;
  }

  // Final attendance deduction / extra-class pay from the latest marks.
  try {
    const attendance = await buildSalaryAttendance(staffIdOf(record), record.month, record.year);
    applyAttendanceToRecord(record, attendance);
  } catch (err) {
    console.error('[salary] Could not apply attendance before payment:', err?.message || err);
  }
  if (record.baseAmount != null) {
    record.amount = Math.max(
      0,
      Math.round((record.baseAmount - (record.attendanceDeduction || 0) + (record.extraClassPay || 0)) * 100) / 100
    );
  }

  if (record.payType === 'percentage' && !(baseOf(record) > 0)) {
    throw new ApiError(400, 'Enter the calculated percentage amount before marking paid');
  }
  if (!(baseOf(record) > 0)) {
    throw new ApiError(400, 'Salary amount must be greater than zero');
  }

  // Final advance / loan deduction for this voucher (net = amount − deduction).
  await advanceService.prepareDeductionsForPayment(record);

  record.status = 'paid';
  record.paidAt = new Date();
  record.paymentMethod = paymentMethod || 'bank_transfer';
  if (notes !== undefined) record.notes = notes || '';
  record.recordedBy = userId;
  if (!record.voucherNumber && record.staffId) {
    record.voucherNumber = voucherNumber(record.staffId, record.month, record.year);
  }
  await record.save();
  await advanceService.applyDeductionsFromPaidVoucher(record, userId);
  return record;
}

/**
 * Mark many pending vouchers paid in one request.
 * Skips already paid/cancelled and any voucher still missing a positive amount.
 */
async function recordBulkSalaryPayments({ ids, paymentMethod, notes }, userId) {
  const uniqueIds = [...new Set((Array.isArray(ids) ? ids : []).map(String).filter(Boolean))];
  if (!uniqueIds.length) throw new ApiError(400, 'Select at least one salary voucher');
  if (uniqueIds.length > 200) throw new ApiError(400, 'You can pay at most 200 vouchers at once');

  let paid = 0;
  let skipped = 0;
  const errors = [];
  let totalAmount = 0;

  for (const id of uniqueIds) {
    try {
      const record = await AcademySalaryRecord.findById(id);
      if (!record) {
        skipped += 1;
        errors.push({ id, reason: 'Not found' });
        continue;
      }
      if (record.status === 'paid') {
        skipped += 1;
        errors.push({ id, reason: 'Already paid' });
        continue;
      }
      if (record.status === 'cancelled') {
        skipped += 1;
        errors.push({ id, reason: 'Cancelled' });
        continue;
      }
      if (!(baseOf(record) > 0)) {
        skipped += 1;
        errors.push({ id, reason: 'Amount is zero — pay individually' });
        continue;
      }

      const saved = await recordSalaryPayment(
        id,
        { paymentMethod, notes: notes !== undefined ? notes : undefined },
        userId
      );
      paid += 1;
      totalAmount += Number(saved.netAmount ?? saved.amount) || 0;
    } catch (err) {
      skipped += 1;
      errors.push({ id, reason: err?.message || 'Failed' });
    }
  }

  return {
    paid,
    skipped,
    totalAmount: Math.round(totalAmount * 100) / 100,
    errors: errors.slice(0, 20),
  };
}

/** Update pending voucher amount (mainly for percentage staff). */
async function updateSalaryAmount(id, amount, userId) {
  const record = await AcademySalaryRecord.findById(id);
  if (!record) throw new ApiError(404, 'Salary record not found');
  if (record.status !== 'pending') {
    throw new ApiError(400, 'Only pending salary vouchers can be edited');
  }
  const n = Number(amount);
  if (Number.isNaN(n) || n < 0) throw new ApiError(400, 'Invalid salary amount');
  // Edited amount = salary before attendance; deduction / extra pay are re-applied.
  record.baseAmount = n;
  if (record.payType === 'percentage') {
    record.calculationSource = 'manual';
  }
  record.recordedBy = userId;
  await record.save();
  await refreshAttendanceOnRecords([record]);
  await advanceService.safeRefreshStaff(record.staffId);
  const fresh = await AcademySalaryRecord.findById(id);
  return fresh.populate({
    path: 'staffId',
    select: 'name email phone salary payType salaryPercentage profileImage designation canLogin',
    populate: { path: 'role', select: 'name' },
  });
}

/**
 * Single voucher for the salary detail page.
 * Percentage vouchers include live per-student pool lines so the UI can show
 * “one line per student” even for older vouchers that only stored subject totals.
 */
async function getSalaryRecordById(id) {
  const current = await AcademySalaryRecord.findById(id);
  if (current?.status === 'pending') await refreshAttendanceOnRecords([current]);

  const record = await populateCreatedBy(
    AcademySalaryRecord.findById(id).populate({
      path: 'staffId',
      select: 'name email phone salary payType salaryPercentage profileImage aiEmployeeId createdAt designation jobDescription canLogin',
      populate: { path: 'role', select: 'name' },
    })
  );
  if (!record) throw new ApiError(404, 'Salary record not found');

  const [enriched] = await enrichBreakdownWithSubjectShares([record]);
  const staff = enriched.staffId && typeof enriched.staffId === 'object' ? enriched.staffId : null;
  const isPercentage =
    enriched.payType === 'percentage' ||
    enriched.calculationSource === 'tuition_pool' ||
    staff?.payType === 'percentage';

  if (isPercentage && staff?._id) {
    const live = await calculateTeacherPercentageSalary(staff._id, staff, { month: enriched.month });
    // Compare the pool result with the salary before attendance deductions.
    const storedAmount = baseOf(enriched);
    const liveAmount = Number(live.amount) || 0;
    enriched.calculationBreakdown = live.breakdown;
    enriched.detailMeta = {
      liveAmount,
      storedAmount,
      amountMatchesLive: Math.abs(liveAmount - storedAmount) < 0.02,
      teacherPercentage:
        typeof enriched.salaryPercentage === 'number'
          ? enriched.salaryPercentage
          : Number(staff.salaryPercentage) || live.salaryPercentage || 0,
      formula:
        'Salary = teacher% × Σ (tuition × weight). Full package uses subject share%; part-time splits tuition equally across enrolled subjects. Admission fee is never included.',
    };
  } else {
    enriched.detailMeta = {
      liveAmount: baseOf(enriched),
      storedAmount: baseOf(enriched),
      amountMatchesLive: true,
      teacherPercentage: 0,
      formula: 'Fixed salary from staff profile (or manual amount on the voucher).',
    };
  }

  if (staff?._id) {
    enriched.attendance = await buildSalaryAttendance(staff._id, enriched.month, enriched.year);
    if (!isPercentage) {
      try {
        enriched.classAllocation = await buildFixedClassAllocation(
          staff._id,
          baseOf(enriched),
          enriched.attendance
        );
      } catch (err) {
        console.error('[salary] Could not split fixed salary by class:', err?.message || err);
        enriched.classAllocation = { basis: 'none', lines: [] };
      }
    }
  }

  return enriched;
}

async function getSalarySummary({ month, year, roleName, staffId }) {
  const q = await buildSalaryQuery({ month, year, roleName, staffId });
  const records = await AcademySalaryRecord.find(q).lean();

  const byStatus = { pending: 0, paid: 0, cancelled: 0 };
  let totalPaid = 0;
  let totalPending = 0;
  let totalAdvanceDeducted = 0;

  records.forEach((r) => {
    if (byStatus[r.status] != null) byStatus[r.status] += 1;
    // Cash actually handed over = salary − advance / loan recovery.
    const deduction = Number(r.advanceDeductionTotal) || 0;
    const net = Math.max(0, (Number(r.amount) || 0) - deduction);
    if (r.status === 'paid') {
      totalPaid += net;
      totalAdvanceDeducted += deduction;
    }
    if (r.status === 'pending') totalPending += net;
  });

  const roleIds = await staffRoleIds();
  const userQ = {
    isActive: true,
    role: { $in: roleIds },
    $or: [{ salary: { $gt: 0 } }, { payType: 'percentage', salaryPercentage: { $gt: 0 } }],
  };
  if (roleName) {
    const role = await Role.findOne({ name: roleName });
    if (role) userQ.role = role._id;
  }
  const activeStaff = await User.countDocuments(userQ);

  return {
    recordsCount: records.length,
    totalPaid,
    totalPending,
    totalAdvanceDeducted,
    byStatus,
    activeStaff,
  };
}

/**
 * All vouchers matching filters, with attendance attached — for bulk summary salary slips.
 * Skips live % recalculation and student class allocation (not needed for summary slips).
 */
async function listSalaryRecordsForSlips({
  month,
  year,
  status,
  roleName,
  search,
  ids,
}) {
  let q;
  if (Array.isArray(ids) && ids.length) {
    q = { _id: { $in: ids } };
  } else {
    q = await buildSalaryQuery({ status, month, year, roleName });
    const s = String(search || '').trim();
    if (s) {
      const escaped = s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const rx = { $regex: escaped, $options: 'i' };
      const users = await User.find({
        $or: [{ name: rx }, { email: rx }, { phone: rx }, { designation: rx }],
      }).select('_id');
      q = {
        $and: [
          q,
          {
            $or: [
              { staffId: { $in: users.map((u) => u._id) } },
              { voucherNumber: rx },
              { notes: rx },
            ],
          },
        ],
      };
    }
  }

  const items = await AcademySalaryRecord.find(q)
    .populate({
      path: 'staffId',
      select:
        'name email phone salary payType salaryPercentage profileImage aiEmployeeId createdAt designation jobDescription canLogin',
      populate: { path: 'role', select: 'name' },
    })
    .sort({ year: -1, month: -1, createdAt: -1 });

  // Unpaid vouchers follow the latest attendance before printing.
  let docs = items;
  if (await refreshAttendanceOnRecords(items)) {
    docs = await AcademySalaryRecord.find({ _id: { $in: items.map((r) => r._id) } })
      .populate({
        path: 'staffId',
        select:
          'name email phone salary payType salaryPercentage profileImage aiEmployeeId createdAt designation jobDescription canLogin',
        populate: { path: 'role', select: 'name' },
      });
  }
  const enriched = await enrichBreakdownWithSubjectShares(docs);
  enriched.sort((a, b) => {
    const an = String(a.staffId?.name || '').toLowerCase();
    const bn = String(b.staffId?.name || '').toLowerCase();
    return an.localeCompare(bn);
  });

  const attendancePairs = [];
  for (const rec of enriched) {
    const staff = rec.staffId && typeof rec.staffId === 'object' ? rec.staffId : null;
    if (staff?._id) {
      attendancePairs.push({ staffId: staff._id, month: rec.month, year: rec.year });
    }
  }
  // One listMonth + one daily query per calendar month (not per employee).
  const attendanceByKey = await buildSalaryAttendanceForMany(attendancePairs);

  for (const rec of enriched) {
    const staff = rec.staffId && typeof rec.staffId === 'object' ? rec.staffId : null;
    const isPercentage =
      rec.payType === 'percentage' ||
      rec.calculationSource === 'tuition_pool' ||
      staff?.payType === 'percentage';
    rec.detailMeta = {
      teacherPercentage:
        typeof rec.salaryPercentage === 'number'
          ? rec.salaryPercentage
          : Number(staff?.salaryPercentage) || 0,
    };
    if (staff?._id) {
      const key = `${staff._id}|${rec.year}-${String(rec.month).padStart(2, '0')}`;
      rec.attendance = attendanceByKey.get(key) || {
        period: `${rec.year}-${String(rec.month).padStart(2, '0')}`,
        classes: null,
        daily: null,
      };
    }
    // Summary slips do not list students; keep allocation empty for fixed pay.
    if (!isPercentage) {
      rec.classAllocation = { basis: 'none', lines: [] };
    }
  }

  return enriched;
}

module.exports = {
  listSalaryRecords,
  listSalaryRecordsForSlips,
  getSalaryRecordById,
  enrichBreakdownWithSubjectShares,
  generateMonthlySalaries,
  recalculatePercentageSalaries,
  recalculateUnpaidPercentageSalariesAfterWeightChange,
  recalculateUnpaidPercentageSalariesForStaff,
  safeRefreshUnpaidPercentageSalaries,
  safeRefreshUnpaidPercentageSalariesForStaff,
  recordSalaryPayment,
  recordBulkSalaryPayments,
  updateSalaryAmount,
  getSalarySummary,
};
