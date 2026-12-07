const catchAsync = require('../../utils/catchAsync');
const { exportClassCollectionReport: exportClassCollectionReportFile } = require('../../services/academy/classCollectionReportService');
const ApiError = require('../../utils/ApiError');
const feeService = require('../../services/academy/academyFeeService');
const {
  renderFeeReceiptPdf,
  renderFeeChallanPdf,
} = require('../../services/academy/academyFeeReceiptService');
const rt = require('../../services/realtime/academyRealtime');
const { describeStudentFeeRelief } = require('../../services/academy/concessionCategoryService');
const {
  roleNameOf,
  linkedStudentIdsForParent,
  assertParentOwnsStudent,
} = require('../../utils/parentScope');

/** YYYY-MM-DD query value, or undefined. */
function ymdQuery(value) {
  const v = String(value || '');
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined;
}

/** Date-range filters: dateFrom/dateTo = paid date, periodFrom/periodTo = billing month. */
function rangeQuery(req) {
  return {
    dateFrom: ymdQuery(req.query.dateFrom),
    dateTo: ymdQuery(req.query.dateTo),
    periodFrom: ymdQuery(req.query.periodFrom),
    periodTo: ymdQuery(req.query.periodTo),
  };
}

const list = catchAsync(async (req, res) => {
  const isParent = roleNameOf(req) === 'parent';

  const studentId = req.query.studentId;
  if (isParent && studentId) {
    await assertParentOwnsStudent(req, studentId);
  }

  let studentIds;
  if (isParent && !studentId) {
    studentIds = await linkedStudentIdsForParent(req);
  }

  const result = await feeService.listFeeRecords({
    page: Number(req.query.page) || 1,
    limit: Number(req.query.limit) || 20,
    studentId: studentId || undefined,
    studentIds,
    status: req.query.status,
    month: req.query.month,
    year: req.query.year,
    classId: isParent ? undefined : req.query.classId,
    sectionId: isParent ? undefined : req.query.sectionId,
    feeType: req.query.feeType,
    sessionId: isParent ? undefined : req.query.sessionId,
    search: req.query.search,
    ...rangeQuery(req),
  });
  res.json({ success: true, data: result.items, pagination: result.pagination });
});

const generate = catchAsync(async (req, res) => {
  const data = await feeService.generateMonthlyFees(req.body, req.user._id);
  rt.feeCrud('generated', data?._id || 'batch');
  res.status(201).json({ success: true, data });
});

const addStationery = catchAsync(async (req, res) => {
  const data = await feeService.addStationeryCharge(req.body.studentId, req.body, req.user._id);
  rt.feeCrud('created', data._id);
  res.status(201).json({ success: true, data });
});

const resyncCharges = catchAsync(async (req, res) => {
  const data = await feeService.resyncSeparateChargeChallans(req.body || {}, req.user._id);
  rt.feeCrud('updated', 'resync-charges');
  res.json({ success: true, data });
});

const receipt = catchAsync(async (req, res) => {
  const record = await feeService.getFeeRecordById(req.params.id);
  const studentId = record.studentId?._id || record.studentId;
  await assertParentOwnsStudent(req, studentId);

  const size = String(req.query.size || 'a4').toLowerCase();
  if (!['a4', 'thermal'].includes(size)) {
    throw new ApiError(400, 'Print size must be a4 or thermal');
  }

  const unpaid = record.status === 'pending' || record.status === 'overdue';
  const meta = {
    generatedAt: new Date(),
    generatedBy: req.user?.name || req.user?.email || '',
    feeRelief: await describeStudentFeeRelief(studentId),
  };
  const buffer = unpaid
    ? await renderFeeChallanPdf([record], meta, size)
    : await renderFeeReceiptPdf(record, meta, size);
  const kind = unpaid ? 'challan' : 'receipt';
  const suffix = size === 'thermal' ? 'thermal' : 'a4';
  const filename = `${record.receiptNumber || `fee-${kind}-${record._id}`}-${suffix}.pdf`.replace(
    /[^\w.-]+/g,
    '_'
  );
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
  res.send(buffer);
});

const challan = catchAsync(async (req, res) => {
  const months = req.query.months ? Number(req.query.months) : undefined;
  if (req.query.months && (!Number.isInteger(months) || months < 1 || months > 24)) {
    throw new ApiError(400, 'Months must be between 1 and 24');
  }

  let records = await feeService.listUnpaidForChallan(req.params.studentId, months);
  if (!records.length) {
    throw new ApiError(400, 'No unpaid fees to print');
  }
  const studentId = records[0].studentId?._id || records[0].studentId;
  await assertParentOwnsStudent(req, studentId);

  const size = String(req.query.size || 'a4').toLowerCase();
  if (!['a4', 'thermal'].includes(size)) {
    throw new ApiError(400, 'Print size must be a4 or thermal');
  }

  // Optional chargeIds (comma-separated) — only checked charges are baked into the challan.
  if (req.query.chargeIds !== undefined) {
    const chargeIds = String(req.query.chargeIds || '')
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean);
    const feeRecordIds = records
      .filter((r) => r.feeType === 'monthly' || r.feeType === 'admission')
      .map((r) => r._id);
    if (feeRecordIds.length) {
      await feeService.applySelectedChargesToFees(feeRecordIds, chargeIds);
      records = await feeService.listUnpaidForChallan(req.params.studentId, months);
    }
  }

  const buffer = await renderFeeChallanPdf(
    records,
    {
      generatedAt: new Date(),
      generatedBy: req.user?.name || req.user?.email || '',
      feeRelief: await describeStudentFeeRelief(studentId),
    },
    size
  );
  const suffix = size === 'thermal' ? 'thermal' : 'a4';
  const filename = `fee-challan-${records.length}m-${suffix}.pdf`;
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
  res.send(buffer);
});

const applyCharges = catchAsync(async (req, res) => {
  const data = await feeService.applySelectedChargesToFees(
    req.body.feeRecordIds,
    req.body.chargeIds || []
  );
  rt.feeCrud('updated', data[0]?._id || 'charges');
  res.json({ success: true, data });
});

const update = catchAsync(async (req, res) => {
  const data = await feeService.updateFeeRecord(req.params.id, req.body, req.file);
  rt.feeCrud('updated', req.params.id);
  res.json({ success: true, data });
});

const pay = catchAsync(async (req, res) => {
  const result = await feeService.recordPayment(req.params.id, req.body, req.user._id, req.file);
  rt.feeCrud('updated', req.params.id);
  res.json({
    success: true,
    data: result.record,
    needsSectionAssignment: result.needsSectionAssignment,
    studentId: result.record?.studentId?._id || result.record?.studentId,
  });
});

const payMany = catchAsync(async (req, res) => {
  const data = await feeService.recordPayments(req.body.feeRecordIds, req.body, req.user._id, req.file);
  rt.feeCrud('updated', 'batch');
  res.json({
    success: true,
    data,
    needsSectionAssignment: data.needsSectionAssignment,
    studentId: data.studentId,
  });
});

const waive = catchAsync(async (req, res) => {
  const data = await feeService.waiveFee(req.params.id, { reason: req.body.reason }, req.user._id);
  rt.feeCrud('updated', req.params.id);
  res.json({ success: true, data });
});

const unwaive = catchAsync(async (req, res) => {
  const data = await feeService.unwaiveFee(req.params.id, { reason: req.body.reason }, req.user._id);
  rt.feeCrud('updated', req.params.id);
  res.json({ success: true, data });
});

const reverse = catchAsync(async (req, res) => {
  const data = await feeService.reversePayment(
    req.params.id,
    { reason: req.body.reason, kind: 'reverse' },
    req.user._id
  );
  rt.feeCrud('updated', req.params.id);
  res.json({ success: true, data });
});

const refund = catchAsync(async (req, res) => {
  const data = await feeService.reversePayment(
    req.params.id,
    { reason: req.body.reason, kind: 'refund' },
    req.user._id
  );
  rt.feeCrud('updated', req.params.id);
  res.json({ success: true, data });
});

const transfer = catchAsync(async (req, res) => {
  const data = await feeService.transferPayment(req.params.id, req.body, req.user._id);
  rt.feeCrud('updated', req.params.id);
  if (data.to?._id) rt.feeCrud('updated', data.to._id);
  res.json({
    success: true,
    data,
    needsSectionAssignment: data.needsSectionAssignment,
    studentId: data.studentId,
  });
});

const studentHistory = catchAsync(async (req, res) => {
  await assertParentOwnsStudent(req, req.params.studentId);
  const data = await feeService.getStudentFeeHistory(req.params.studentId);
  res.json({ success: true, data });
});

const summary = catchAsync(async (req, res) => {
  const isParent = roleNameOf(req) === 'parent';

  const studentId = req.query.studentId;
  if (isParent && studentId) {
    await assertParentOwnsStudent(req, studentId);
  }

  let studentIds;
  if (isParent && !studentId) {
    studentIds = await linkedStudentIdsForParent(req);
  }

  const data = await feeService.getFeeSummary({
    month: req.query.month ? Number(req.query.month) : undefined,
    year: req.query.year ? Number(req.query.year) : undefined,
    classId: isParent ? undefined : req.query.classId,
    sectionId: isParent ? undefined : req.query.sectionId,
    studentId: studentId || undefined,
    studentIds,
    sessionId: isParent ? undefined : req.query.sessionId,
    ...rangeQuery(req),
  });
  res.json({ success: true, data });
});

const defaulters = catchAsync(async (req, res) => {
  const result = await feeService.listFeeDefaulters({
    page: Number(req.query.page) || 1,
    limit: Number(req.query.limit) || 20,
    classId: req.query.classId,
    month: req.query.month ? Number(req.query.month) : undefined,
    year: req.query.year ? Number(req.query.year) : undefined,
    search: req.query.search,
    sessionId: req.query.sessionId,
    periodFrom: ymdQuery(req.query.periodFrom),
    periodTo: ymdQuery(req.query.periodTo),
  });
  res.json({ success: true, data: result.items, pagination: result.pagination });
});

const defaultersSummary = catchAsync(async (req, res) => {
  const data = await feeService.getDefaultersSummary({
    classId: req.query.classId,
    month: req.query.month ? Number(req.query.month) : undefined,
    year: req.query.year ? Number(req.query.year) : undefined,
    sessionId: req.query.sessionId,
    periodFrom: ymdQuery(req.query.periodFrom),
    periodTo: ymdQuery(req.query.periodTo),
  });
  res.json({ success: true, data });
});

function defaulterExportQuery(req) {
  return {
    classId: req.query.classId,
    month: req.query.month ? Number(req.query.month) : undefined,
    year: req.query.year ? Number(req.query.year) : undefined,
    search: req.query.search,
    sessionId: req.query.sessionId,
    periodFrom: ymdQuery(req.query.periodFrom),
    periodTo: ymdQuery(req.query.periodTo),
  };
}

function feeReportFileBase(prefix, query) {
  const parts = [prefix];
  if (query.dateFrom && query.dateTo) {
    parts.push(query.dateFrom === query.dateTo ? query.dateFrom : `${query.dateFrom}_to_${query.dateTo}`);
  } else if (query.periodFrom && query.periodTo) {
    parts.push(`${query.periodFrom}_to_${query.periodTo}`);
  }
  if (query.month && query.year) {
    const monthNames = [
      'January',
      'February',
      'March',
      'April',
      'May',
      'June',
      'July',
      'August',
      'September',
      'October',
      'November',
      'December',
    ];
    const m = monthNames[Number(query.month) - 1] || String(query.month);
    parts.push(`${m}-${query.year}`);
  } else if (query.year) {
    parts.push(String(query.year));
  }
  return parts.join('_');
}

const exportDefaulters = catchAsync(async (req, res) => {
  const q = defaulterExportQuery(req);
  const csv = await feeService.exportFeeDefaulters(q);
  const base = feeReportFileBase('Fee-Defaulters', q);
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="${base}.csv"`);
  res.send(csv);
});

const exportDefaultersMonthWise = catchAsync(async (req, res) => {
  const format = String(req.query.format || 'xlsx').toLowerCase() === 'pdf' ? 'pdf' : 'xlsx';
  const q = defaulterExportQuery(req);
  const buffer = await feeService.exportFeeDefaultersMonthWise({
    ...q,
    format,
  });
  const base = feeReportFileBase('Fee-Defaulters', q);
  if (format === 'pdf') {
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${base}.pdf"`);
  } else {
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${base}.xlsx"`);
  }
  res.send(Buffer.from(buffer));
});

function paidExportQuery(req) {
  return {
    classId: req.query.classId,
    month: req.query.month ? Number(req.query.month) : undefined,
    year: req.query.year ? Number(req.query.year) : undefined,
    search: req.query.search,
    sessionId: req.query.sessionId,
    feeType: req.query.feeType,
    dateFrom: ymdQuery(req.query.dateFrom),
    dateTo: ymdQuery(req.query.dateTo),
    periodFrom: ymdQuery(req.query.periodFrom),
    periodTo: ymdQuery(req.query.periodTo),
  };
}

const exportPaidFees = catchAsync(async (req, res) => {
  const q = paidExportQuery(req);
  const csv = await feeService.exportPaidFees(q);
  const base = feeReportFileBase('Paid-Fees', q);
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="${base}.csv"`);
  res.send(csv);
});

const exportPaidFeesReport = catchAsync(async (req, res) => {
  const format = String(req.query.format || 'xlsx').toLowerCase() === 'pdf' ? 'pdf' : 'xlsx';
  const q = paidExportQuery(req);
  const variant = req.query.variant === 'summary' ? 'summary' : 'details';
  const buffer = await feeService.exportPaidFeesReport({
    ...q,
    format,
    variant,
  });
  const base = feeReportFileBase(variant === 'summary' ? 'Paid-Fee-Summary' : 'Paid-Fees', q);
  if (format === 'pdf') {
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${base}.pdf"`);
  } else {
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${base}.xlsx"`);
  }
  res.send(Buffer.from(buffer));
});

const exportClassCollectionReport = catchAsync(async (req, res) => {
  const format = String(req.query.format || 'xlsx').toLowerCase() === 'pdf' ? 'pdf' : 'xlsx';
  const q = {
    month: Number(req.query.month),
    year: Number(req.query.year),
    classId: req.query.classId,
    sessionId: req.query.sessionId,
  };
  const buffer = await exportClassCollectionReportFile({ ...q, format });
  const base = feeReportFileBase('Class-Fee-Collection', q);
  if (format === 'pdf') {
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${base}.pdf"`);
  } else {
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${base}.xlsx"`);
  }
  res.send(Buffer.from(buffer));
});

const exportClassAccountsReport = catchAsync(async (req, res) => {
  const format = String(req.query.format || 'xlsx').toLowerCase() === 'pdf' ? 'pdf' : 'xlsx';
  const q = {
    classId: req.query.classId,
    sectionId: req.query.sectionId,
    sessionId: req.query.sessionId,
  };
  const buffer = await feeService.exportClassAccountsReport({ ...q, format });
  const base = feeReportFileBase('Class-Accounts', q);
  if (format === 'pdf') {
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${base}.pdf"`);
  } else {
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${base}.xlsx"`);
  }
  res.send(Buffer.from(buffer));
});

module.exports = {
  list,
  generate,
  addStationery,
  resyncCharges,
  update,
  pay,
  payMany,
  reverse,
  refund,
  waive,
  unwaive,
  transfer,
  applyCharges,
  receipt,
  challan,
  studentHistory,
  summary,
  defaulters,
  defaultersSummary,
  exportDefaulters,
  exportDefaultersMonthWise,
  exportPaidFees,
  exportPaidFeesReport,
  exportClassAccountsReport,
  exportClassCollectionReport,
};
