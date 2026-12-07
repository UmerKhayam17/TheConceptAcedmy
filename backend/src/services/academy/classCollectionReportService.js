/**
 * Class-wise Fee Collection Report — one row per class + section for one fee month:
 *   total students · paid · exempted · full waiver · total collection · one column per subject.
 *
 * Collection = monthly tuition actually received for that month (admission and
 * additional charges are left out). Subject shares split that collection with the
 * same rule as percentage teacher pay (percentageSalaryCalculator):
 *   full package → subject tuition share %, part-time → equal split across subjects taken.
 */

const AcademyStudent = require('../../models/academy/AcademyStudent');
const AcademyClass = require('../../models/academy/AcademyClass');
require('../../models/academy/AcademySection');
require('../../models/academy/AcademySubject');
const AcademyFeeRecord = require('../../models/academy/AcademyFeeRecord');
const Session = require('../../models/Session');
const PDFDocument = require('pdfkit');
const { renderBrandedExcel, renderBrandedPdf } = require('./academyReportDocument');
const { subjectWeightForStudent, roundMoney } = require('./percentageSalaryCalculator');

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

/** Students who have left sit in "LEFT" classes / sections — not part of collection. */
function isLeftClass(className, sectionName) {
  const rx = /(^|[\s_-])left([\s_-]|$)/i;
  return rx.test(String(className || '')) || rx.test(String(sectionName || ''));
}

/** Net monthly tuition the student is billed (fee − concession / exemption). */
function billedTuition(student) {
  const fee = Math.max(0, Number(student.monthlyFee) || 0);
  const discount = Math.min(Math.max(0, Number(student.monthlyFeeDiscount) || 0), fee);
  return fee - discount;
}

function hasRelief(student) {
  return (
    student.feeReliefType === 'concession' ||
    student.feeReliefType === 'exemption' ||
    Boolean(student.concessionCategory) ||
    Number(student.monthlyFeeDiscount) > 0
  );
}

/** Tuition received on one monthly voucher (part-payments counted pro rata). */
function tuitionReceived(record) {
  if (!record) return 0;
  const amount = Number(record.amount) || 0;
  const received =
    record.status === 'paid' ? amount : Math.min(amount, Number(record.paidAmount) || 0);
  if (!(received > 0)) return 0;
  const parts = record.components || [];
  if (!parts.length) return received;
  const tuition = parts
    .filter((c) => c.kind === 'tuition')
    .reduce((s, c) => s + (Number(c.amount) || 0), 0);
  if (!(amount > 0)) return 0;
  return roundMoney(received * (Math.min(tuition, amount) / amount));
}

function subjectKey(name) {
  return String(name || '').trim().toUpperCase();
}

async function loadClassCollectionRows({ month, year, sessionId, classId }) {
  const studentQ = { status: 'active' };
  if (classId) {
    studentQ.classId = classId;
  } else if (sessionId) {
    const classes = await AcademyClass.find({ sessionId }).select('_id').lean();
    studentQ.classId = { $in: classes.map((c) => c._id) };
  }

  const students = await AcademyStudent.find(studentQ)
    .select(
      'classId sectionId monthlyFee monthlyFeeDiscount feeReliefType concessionCategory selectedSubjects isFullPackage'
    )
    .populate({ path: 'classId', select: 'className' })
    .populate({ path: 'sectionId', select: 'sectionName' })
    .populate({ path: 'selectedSubjects', select: 'subjectName tuitionSharePercent status' })
    .lean();

  const fees = await AcademyFeeRecord.find({
    studentId: { $in: students.map((s) => s._id) },
    month,
    year,
    feeType: 'monthly',
  })
    .select('studentId amount paidAmount status components')
    .lean();
  const feeByStudent = new Map(fees.map((f) => [String(f.studentId), f]));

  const groups = new Map();
  const subjectNames = new Map();

  for (const st of students) {
    const className = st.classId?.className || '';
    const sectionName = st.sectionId?.sectionName || '—';
    if (isLeftClass(className, sectionName)) continue;

    const key = `${st.classId?._id || ''}|${st.sectionId?._id || ''}`;
    let g = groups.get(key);
    if (!g) {
      g = { className, sectionName, total: 0, paid: 0, exempted: 0, fullWaiver: 0, collection: 0, shares: {} };
      g.subjectKeys = new Set();
      /** subject key → tuition share % defined on this class's subject. */
      g.subjectPct = new Map();
      groups.set(key, g);
    }
    g.total += 1;

    const billed = billedTuition(st);
    const fee = feeByStudent.get(String(st._id));
    if (billed <= 0) {
      g.fullWaiver += 1;
    } else {
      if (hasRelief(st)) g.exempted += 1;
      if (fee?.status === 'paid') g.paid += 1;
    }

    // Every subject this section studies gets a column (0 when nothing was collected).
    const activeSubjects = (st.selectedSubjects || []).filter(
      (subj) => subj?.subjectName && subj.status !== 'inactive'
    );
    for (const subj of activeSubjects) {
      const sk = subjectKey(subj.subjectName);
      if (!subjectNames.has(sk)) subjectNames.set(sk, String(subj.subjectName).trim());
      if (!g.subjectPct.has(sk)) g.subjectPct.set(sk, Number(subj.tuitionSharePercent) || 0);
      g.subjectKeys.add(sk);
    }

    const received = tuitionReceived(fee);
    if (!(received > 0)) continue;
    g.collection = roundMoney(g.collection + received);

    // Same weights as teacher pay, applied to what was actually received.
    for (const subj of activeSubjects) {
      const w = subjectWeightForStudent({ ...st, monthlyFee: billed, monthlyFeeDiscount: 0 }, subj);
      if (!(w > 0)) continue;
      const sk = subjectKey(subj.subjectName);
      g.shares[sk] = roundMoney((g.shares[sk] || 0) + received * w);
    }
  }

  const rows = [...groups.values()].sort(
    (a, b) =>
      a.className.localeCompare(b.className, undefined, { numeric: true, sensitivity: 'base' }) ||
      a.sectionName.localeCompare(b.sectionName, undefined, { numeric: true, sensitivity: 'base' })
  );
  const subjects = [...subjectNames.entries()]
    .sort((a, b) => a[1].localeCompare(b[1], undefined, { sensitivity: 'base' }))
    .map(([key, name]) => ({ key, name }));

  return { rows, subjects };
}

/**
 * Sections whose subjects carry the same predefined share % go in one table, so every
 * subject header shows ONE exact % (e.g. 9th/10th: Biology 15%, 11th/12th: Biology 20%).
 */
function groupBySubjectPercent(rows) {
  const tables = [];
  for (const r of rows) {
    const fits = (t) => [...r.subjectPct].every(([sk, pct]) => !t.pct.has(sk) || t.pct.get(sk) === pct);
    let t = tables.find(fits);
    if (!t) {
      t = { rows: [], pct: new Map() };
      tables.push(t);
    }
    t.rows.push(r);
    r.subjectPct.forEach((pct, sk) => t.pct.set(sk, pct));
  }
  return tables;
}

/** Predefined % as stored on the subject (13.333 stays 13.333). */
function pctLabel(p) {
  return `${Math.round((Number(p) || 0) * 1000) / 1000}%`;
}

/** Header text size used for this report (pt) before any fitting. */
const HEADER_FONT = 8;
const HEADER_PAD = 3;
let measureDoc = null;

/** Width (pt) the longest word of a header needs at HEADER_FONT bold, padding included. */
function headerWordWidth(header) {
  if (!measureDoc) measureDoc = new PDFDocument({ size: 'A4', autoFirstPage: false });
  measureDoc.font('Helvetica-Bold').fontSize(HEADER_FONT);
  const longest = String(header || '')
    .split(/\s+/)
    .reduce((max, w) => Math.max(max, measureDoc.widthOfString(w)), 0);
  return Math.ceil(longest + HEADER_PAD * 2 + 2);
}

function buildTable(group, subjectsOrdered) {
  const rows = group.rows;
  const subjects = subjectsOrdered.filter((s) => group.pct.has(s.key));
  const subjectCol = (i) => `subj_${i}`;

  const tableRows = rows.map((r) => {
    const row = {
      className: r.className,
      sectionName: r.sectionName,
      total: r.total,
      paid: r.paid,
      exempted: r.exempted,
      fullWaiver: r.fullWaiver,
      collection: Math.round(r.collection),
    };
    subjects.forEach((s, i) => {
      // "—" = this section does not study the subject; 0 = studied but nothing collected.
      row[subjectCol(i)] = r.subjectKeys.has(s.key) ? Math.round(r.shares[s.key] || 0) : '—';
    });
    return row;
  });

  if (tableRows.length) {
    const sum = (k) => rows.reduce((n, r) => n + (Number(r[k]) || 0), 0);
    const total = {
      _isTotal: true,
      className: 'Total',
      sectionName: '',
      total: sum('total'),
      paid: sum('paid'),
      exempted: sum('exempted'),
      fullWaiver: sum('fullWaiver'),
      collection: Math.round(sum('collection')),
    };
    subjects.forEach((s, i) => {
      total[subjectCol(i)] = Math.round(rows.reduce((n, r) => n + (Number(r.shares[s.key]) || 0), 0));
    });
    tableRows.push(total);
  }

  // A4 landscape inner width ≈ 770pt: fixed columns first, subjects share the rest.
  const fixedPdf = 54 + 40 + 52 + 32 + 56 + 44 + 64;
  // Each subject column gets the width its name needs (MATHEMATICS wider than URDU);
  // spare room is shared out. If the names cannot all fit, every header shrinks by the
  // same factor (headerScale) instead of one long name shrinking on its own.
  const headers = subjects.map((s) => `${s.name}\n${pctLabel(group.pct.get(s.key))}`);
  const need = headers.map((h) => Math.max(34, headerWordWidth(h)));
  const available = 770 - fixedPdf;
  const needSum = need.reduce((n, w) => n + w, 0);
  let headerScale = 1;
  let subjWidths;
  if (!subjects.length) {
    subjWidths = [];
  } else if (needSum <= available) {
    const extra = (available - needSum) / subjects.length;
    subjWidths = need.map((w) => Math.floor(w + extra));
  } else {
    headerScale = available / needSum;
    subjWidths = need.map((w) => Math.floor(w * headerScale));
  }
  const count = (key, header, pdfWidth) => ({
    key, header, excelWidth: 10, pdfWidth, align: 'center', numFmt: '#,##0', shrinkToFit: true,
  });
  const columns = [
    { key: 'className', header: 'Class', excelWidth: 12, pdfWidth: 54, align: 'center' },
    { key: 'sectionName', header: 'Section', excelWidth: 12, pdfWidth: 40, align: 'center' },
    count('total', 'Total Students', 52),
    count('paid', 'Paid', 32),
    count('exempted', 'Exempted', 56),
    count('fullWaiver', 'Full Waiver', 44),
    {
      key: 'collection', header: 'Total Collection', excelWidth: 15, pdfWidth: 64,
      align: 'right', numFmt: '#,##0', shrinkToFit: true,
    },
    ...subjects.map((s, i) => ({
      // Subject name with its predefined share % underneath.
      key: subjectCol(i),
      header: headers[i],
      excelWidth: 14,
      pdfWidth: subjWidths[i],
      align: 'right',
      numFmt: '#,##0',
      shrinkToFit: true,
    })),
  ];

  const classNames = [...new Set(rows.map((r) => r.className))];
  return {
    columns,
    rows: tableRows,
    headerScale,
    classLabel: classNames.join(', '),
    studentCount: rows.reduce((n, r) => n + r.total, 0),
    sectionCount: rows.length,
  };
}

async function exportClassCollectionReport({ month, year, sessionId, classId, format }) {
  const m = Number(month);
  const y = Number(year);
  const { rows, subjects } = await loadClassCollectionRows({ month: m, year: y, sessionId, classId });
  const tables = groupBySubjectPercent(rows).map((g) => buildTable(g, subjects));

  let sessionLabel = '';
  if (sessionId) {
    const session = await Session.findById(sessionId).select('name').lean();
    sessionLabel = session?.name || '';
  }
  const monthLabel = `${MONTHS[m - 1] || ''} ${y}`;
  const title = 'Class-wise Fee Collection Report';
  const metaFor = (t) => ({
    sessionLabel,
    leftFilter: `Classes: ${t.classLabel}`,
    centerFilter: `${t.sectionCount} section${t.sectionCount === 1 ? '' : 's'} · ${t.studentCount} students`,
    rightFilter: `Month: ${monthLabel}`,
    filterLine: `Month: ${monthLabel}`,
    countLabel: `${t.studentCount} students`,
    generatedAt: new Date(),
  });

  const empty = buildTable({ rows: [], pct: new Map() }, subjects);
  const [first = empty, ...rest] = tables;
  const isPdf = String(format).toLowerCase() === 'pdf';
  const payload = {
    title,
    sheetName: first.classLabel ? `Classes ${first.classLabel}`.slice(0, 31) : 'Class collection',
    confidentialLabel: 'Class-wise fee collection',
    subject: 'Fee collection and subject share by class and section',
    columns: first.columns,
    rows: first.rows,
    meta: first.classLabel ? metaFor(first) : { sessionLabel, rightFilter: `Month: ${monthLabel}`, filterLine: `Month: ${monthLabel}` },
    emptyMessage: 'No active students for the selected filters.',
    plain: true,
    layout: 'landscape',
    // Size columns from the real amounts so subject figures are not cut to "1,5...".
    autoFitColumns: true,
    // Grand Total: one merged label cell across Class + Section.
    // Same size as the other amounts (still bold) so the figures do not run into the next column.
    mergeTotalLabel: true,
    totalRowBoost: 0,
    tableFontSize: 7.5,
    // Same header size on every page: the tightest table decides.
    tableHeaderFontSize: Math.max(
      5.5,
      Math.floor(HEADER_FONT * Math.min(1, ...tables.map((t) => t.headerScale)) * 10) / 10
    ),
    tableRowHeight: 26,
    // Next class group continues on the same page when it fits.
    sectionsOnSamePage: true,
  };
  // One extra page (PDF) / sheet (Excel) per group of classes with different subject shares.
  const extras = rest.map((t) => ({
    title,
    sheetName: `Classes ${t.classLabel}`.replace(/[\/?*[\]:]/g, ' ').slice(0, 31),
    columns: t.columns,
    rows: t.rows,
    meta: metaFor(t),
  }));
  payload.sheetName = payload.sheetName.replace(/[\/?*[\]:]/g, ' ');
  if (isPdf) return renderBrandedPdf({ ...payload, additionalSections: extras });
  return renderBrandedExcel({ ...payload, additionalSheets: extras });
}

module.exports = { exportClassCollectionReport, loadClassCollectionRows };
