/**
 * One student's marks per subject: every class test and every exam paper of that subject.
 * Used by the teacher phone app (My Classes → student) and its per-subject PDF download.
 */
const PDFDocument = require('pdfkit');
const ApiError = require('../../utils/ApiError');
const AcademyStudent = require('../../models/academy/AcademyStudent');
const AcademySubject = require('../../models/academy/AcademySubject');
const AcademyAssessment = require('../../models/academy/AcademyAssessment');
const Result = require('../../models/Result');
// Registered here so populate() works even outside the full server (e.g. scripts).
require('../../models/academy/AcademyClass');
require('../../models/academy/AcademySection');
require('../../models/academy/AcademyClassTest');
require('../../models/Exam');
const { isEnrolledInSubject } = require('./studentEnrollment');
const { ACADEMY_BRAND, resolveLogoPath } = require('../../config/academyBrand');
const { letterGrade } = require('../exam/examGrading');

const idOf = (ref) => String(ref?._id || ref || '');
const pctOf = (obtained, total) => (total > 0 ? Math.round((obtained / total) * 1000) / 10 : null);

/**
 * @param {string} studentId
 * @param {{ parentView?: boolean, onlySubjectIds?: string[] | null }} opts
 *   parentView hides marks not published yet; onlySubjectIds limits to those subjects (a teacher's own).
 */
async function getStudentSubjectReport(studentId, { parentView = false, onlySubjectIds = null } = {}) {
  const student = await AcademyStudent.findById(studentId)
    .populate('classId', 'className')
    .populate('sectionId', 'sectionName')
    .lean();
  if (!student) throw new ApiError(404, 'Student not found');

  const [classSubjects, tests, results] = await Promise.all([
    AcademySubject.find({ classId: idOf(student.classId), status: 'active' }).select('subjectName subjectCode').sort({ subjectName: 1 }).lean(),
    AcademyAssessment.find({ studentId: student._id })
      .populate('subjectId', 'subjectName subjectCode')
      .populate('classTestId', 'title seriesLabel examDate totalMarks resultsPublished')
      .sort({ examDate: 1 })
      .lean(),
    Result.find({ academyStudent: student._id })
      .populate('exam', 'title type startDate')
      .populate('subjectMarks.subject', 'subjectName subjectCode')
      .lean(),
  ]);

  const subjects = new Map();
  const ensure = (sub) => {
    const id = idOf(sub);
    if (!id) return null;
    if (!subjects.has(id)) {
      subjects.set(id, { subjectId: id, subjectName: sub?.subjectName || 'Subject', subjectCode: sub?.subjectCode || '', items: [] });
    }
    return subjects.get(id);
  };
  classSubjects.filter((s) => isEnrolledInSubject(student, s._id)).forEach(ensure);

  tests.forEach((a) => {
    const t = a.classTestId && typeof a.classTestId === 'object' ? a.classTestId : null;
    const published = !(t && t.resultsPublished === false);
    if (parentView && !published) return;
    const row = ensure(a.subjectId);
    if (!row) return;
    const total = Number(a.totalMarks ?? t?.totalMarks) || 0;
    const obtained = a.isAbsent ? 0 : Number(a.obtainedMarks) || 0;
    row.items.push({
      kind: 'test',
      title: t?.seriesLabel || t?.title || a.title || 'Test',
      date: a.examDate || t?.examDate || null,
      obtained,
      total,
      absent: Boolean(a.isAbsent),
      pct: a.isAbsent ? 0 : pctOf(obtained, total),
      published,
    });
  });

  results.forEach((r) => {
    if (parentView && !r.isPublished) return;
    (r.subjectMarks || []).forEach((sm) => {
      const row = ensure(sm.subject);
      if (!row) return;
      const total = Number(sm.total) || 0;
      const obtained = sm.absent ? 0 : Number(sm.obtained) || 0;
      row.items.push({
        kind: 'exam',
        title: r.exam?.title || 'Exam',
        date: r.exam?.startDate || r.createdAt || null,
        obtained,
        total,
        absent: Boolean(sm.absent),
        pct: sm.absent ? 0 : pctOf(obtained, total),
        published: Boolean(r.isPublished),
      });
    });
  });

  const allowed = onlySubjectIds ? new Set(onlySubjectIds.map(String)) : null;
  const list = [...subjects.values()].filter((s) => !allowed || allowed.has(s.subjectId)).map((s) => {
    s.items.sort((a, b) => new Date(a.date || 0) - new Date(b.date || 0));
    const obtained = s.items.reduce((n, i) => n + i.obtained, 0);
    const total = s.items.reduce((n, i) => n + i.total, 0);
    const pct = pctOf(obtained, total);
    return {
      ...s,
      tests: s.items.filter((i) => i.kind === 'test').length,
      exams: s.items.filter((i) => i.kind === 'exam').length,
      obtained,
      total,
      pct,
      grade: pct == null ? '' : letterGrade(pct),
    };
  });
  list.sort((a, b) => a.subjectName.localeCompare(b.subjectName));

  return {
    student: {
      _id: String(student._id),
      studentName: student.studentName,
      fatherName: student.fatherName || '',
      rollNumber: student.rollNumber || '',
      studentId: student.studentId || '',
      className: student.classId?.className || '',
      sectionName: student.sectionId?.sectionName || '',
    },
    subjects: list,
  };
}

/** PDF: one student, one subject — every test and exam with marks, %, grade and totals. */
async function renderStudentSubjectReportPdf(studentId, subjectId, opts = {}) {
  const data = await getStudentSubjectReport(studentId, opts);
  const subject = data.subjects.find((s) => s.subjectId === String(subjectId));
  if (!subject) throw new ApiError(404, 'This student has no such subject');
  const st = data.student;

  const doc = new PDFDocument({ size: 'A4', margin: 40 });
  const chunks = [];
  doc.on('data', (c) => chunks.push(c));
  const done = new Promise((resolve) => doc.on('end', () => resolve(Buffer.concat(chunks))));

  const W = doc.page.width - 80;
  const blue = '#0739ac';
  const logo = resolveLogoPath && resolveLogoPath();
  if (logo) {
    try { doc.image(logo, 40, 36, { width: 46 }); } catch { /* logo optional */ }
  }
  doc.fillColor(blue).font('Helvetica-Bold').fontSize(17).text(ACADEMY_BRAND.name, 96, 40);
  doc.fillColor('#475569').font('Helvetica').fontSize(9).text([ACADEMY_BRAND.address, (ACADEMY_BRAND.phones || []).join(' · ')].filter(Boolean).join('  ·  '), 96, 61);
  doc.moveTo(40, 92).lineTo(40 + W, 92).lineWidth(1.5).strokeColor(blue).stroke();

  doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(14).text(`${subject.subjectName} — Subject Progress Report`, 40, 104, { width: W, align: 'center' });

  // Student box
  const boxY = 132;
  doc.roundedRect(40, boxY, W, 58, 6).fillAndStroke('#F1F6FD', '#D6E4F7');
  const info = [
    ['Student', st.studentName], ['Roll no.', st.rollNumber || '—'],
    ['Father', st.fatherName || '—'], ['Class', `${st.className}${st.sectionName ? ` · Section ${st.sectionName}` : ''}`],
  ];
  info.forEach(([k, v], i) => {
    const x = 52 + (i % 2) * (W / 2);
    const y = boxY + 10 + Math.floor(i / 2) * 20;
    doc.fillColor('#64748B').font('Helvetica').fontSize(9).text(k, x, y);
    doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(10.5).text(String(v), x + 52, y - 1, { width: W / 2 - 70, ellipsis: true });
  });

  // Table
  const cols = [
    { h: '#', w: 26, a: 'center' },
    { h: 'Assessment', w: 182, a: 'left' },
    { h: 'Type', w: 52, a: 'center' },
    { h: 'Date', w: 78, a: 'center' },
    { h: 'Marks', w: 72, a: 'center' },
    { h: '%', w: 50, a: 'center' },
    { h: 'Grade', w: W - 460, a: 'center' },
  ];
  let y = boxY + 74;
  const drawRow = (cells, opts2 = {}) => {
    let x = 40;
    if (opts2.fill) doc.rect(40, y, W, 22).fill(opts2.fill);
    cells.forEach((c, i) => {
      doc.fillColor(opts2.color || '#0F172A').font(opts2.bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(9.5)
        .text(String(c), x + 5, y + 6.5, { width: cols[i].w - 10, align: cols[i].a, ellipsis: true, lineBreak: false });
      x += cols[i].w;
    });
    doc.moveTo(40, y + 22).lineTo(40 + W, y + 22).lineWidth(0.5).strokeColor('#E2E8F0').stroke();
    y += 22;
  };
  drawRow(cols.map((c) => c.h), { fill: blue, color: '#FFFFFF', bold: true });
  const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
  if (!subject.items.length) {
    doc.fillColor('#64748B').font('Helvetica').fontSize(10).text('No tests or exams recorded for this subject yet.', 40, y + 10, { width: W, align: 'center' });
    y += 34;
  }
  subject.items.forEach((it, i) => {
    if (y > doc.page.height - 110) { doc.addPage(); y = 50; drawRow(cols.map((c) => c.h), { fill: blue, color: '#FFFFFF', bold: true }); }
    drawRow([
      i + 1,
      it.title,
      it.kind === 'exam' ? 'Exam' : 'Test',
      fmtDate(it.date),
      it.absent ? `A / ${it.total}` : `${it.obtained} / ${it.total}`,
      it.absent ? 'Absent' : it.pct == null ? '—' : `${it.pct}%`,
      it.absent || it.pct == null ? '—' : letterGrade(it.pct),
    ], { fill: i % 2 ? '#F8FAFC' : undefined });
  });
  if (subject.items.length) {
    drawRow(['', 'Overall', `${subject.tests}T · ${subject.exams}E`, '', `${subject.obtained} / ${subject.total}`, subject.pct == null ? '—' : `${subject.pct}%`, subject.grade || '—'], { fill: '#EAF2FD', bold: true });
  }

  // Footer
  doc.fillColor('#94A3B8').font('Helvetica').fontSize(8.5)
    .text(`Generated on ${fmtDate(new Date())} · ${ACADEMY_BRAND.name}`, 40, doc.page.height - 60, { width: W, align: 'center' });

  doc.end();
  return { buffer: await done, filename: `${st.studentName} - ${subject.subjectName} report.pdf` };
}

/**
 * PDF: a whole class/section for one subject — one row per student, one column per test/exam
 * of that subject, then total, average % and grade. Landscape A4; columns are T1, T2… / E1…
 * with a legend underneath.
 */
async function renderClassSubjectReportPdf({ classId, sectionId, subjectId, includeUnpublished = true }) {
  const AcademyClassTest = require('../../models/academy/AcademyClassTest');
  const Exam = require('../../models/Exam');
  const AcademyClass = require('../../models/academy/AcademyClass');
  const AcademySection = require('../../models/academy/AcademySection');
  const { sortStudentsByRollAsc } = require('../../utils/academyStudentSort');

  const [cls, sec, subject] = await Promise.all([
    AcademyClass.findById(classId).select('className').lean(),
    sectionId ? AcademySection.findById(sectionId).select('sectionName').lean() : null,
    AcademySubject.findById(subjectId).select('subjectName').lean(),
  ]);
  if (!cls || !subject) throw new ApiError(404, 'Class or subject not found');

  const sq = { classId, status: { $in: ['active', 'pending_fee'] } };
  if (sectionId) sq.sectionId = sectionId;
  const students = sortStudentsByRollAsc(
    (await AcademyStudent.find(sq).select('studentName rollNumber fatherName isFullPackage selectedSubjects').lean())
      .filter((st) => isEnrolledInSubject(st, subjectId)),
  );
  const sectionMatch = sectionId ? { $or: [{ sectionId }, { sectionId: null }, { sectionId: { $exists: false } }] } : {};
  const tests = (await AcademyClassTest.find({ classId, subjectId, ...sectionMatch }).sort({ examDate: 1 }).lean())
    .filter((t) => includeUnpublished || t.resultsPublished !== false);
  const exams = (await Exam.find({ academyClass: classId, 'dateSheet.subject': subjectId, ...sectionMatch }).sort({ startDate: 1 }).lean());

  const studentIds = students.map((st) => st._id);
  const [marks, results] = await Promise.all([
    AcademyAssessment.find({ classTestId: { $in: tests.map((t) => t._id) }, studentId: { $in: studentIds } }).lean(),
    Result.find({ exam: { $in: exams.map((e) => e._id) }, academyStudent: { $in: studentIds } }).lean(),
  ]);
  const cell = new Map(); // `${colKey}:${studentId}` -> { obtained, total, absent }
  marks.forEach((a) => cell.set(`t${a.classTestId}:${a.studentId}`, { obtained: Number(a.obtainedMarks) || 0, total: Number(a.totalMarks) || 0, absent: Boolean(a.isAbsent) }));
  results.forEach((r) => {
    if (!includeUnpublished && !r.isPublished) return;
    const sm = (r.subjectMarks || []).find((x) => idOf(x.subject) === String(subjectId));
    if (sm) cell.set(`e${r.exam}:${r.academyStudent}`, { obtained: Number(sm.obtained) || 0, total: Number(sm.total) || 0, absent: Boolean(sm.absent) });
  });

  const cols = [
    ...tests.map((t, i) => ({ key: `t${t._id}`, code: `T${i + 1}`, name: t.seriesLabel || t.title || 'Test', date: t.examDate, total: Number(t.totalMarks) || 0 })),
    ...exams.map((e, i) => ({
      key: `e${e._id}`,
      code: `E${i + 1}`,
      name: e.title || 'Exam',
      date: (e.dateSheet || []).find((d) => idOf(d.subject) === String(subjectId))?.date || e.startDate,
      total: Number((e.dateSheet || []).find((d) => idOf(d.subject) === String(subjectId))?.totalMarks) || 0,
    })),
  ];

  // ---------- PDF ----------
  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 32 });
  const chunks = [];
  doc.on('data', (c) => chunks.push(c));
  const done = new Promise((resolve) => doc.on('end', () => resolve(Buffer.concat(chunks))));
  const W = doc.page.width - 64;
  const blue = '#0739ac';
  const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
  const header = () => {
    const logo = resolveLogoPath && resolveLogoPath();
    if (logo) { try { doc.image(logo, 32, 26, { width: 40 }); } catch { /* optional */ } }
    doc.fillColor(blue).font('Helvetica-Bold').fontSize(15).text(ACADEMY_BRAND.name, 80, 28);
    doc.fillColor('#475569').font('Helvetica').fontSize(8.5).text([ACADEMY_BRAND.address, (ACADEMY_BRAND.phones || []).join(' · ')].filter(Boolean).join('  ·  '), 80, 46);
    doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(13)
      .text(`${subject.subjectName} — Class Progress Report`, 32, 30, { width: W, align: 'right' });
    doc.fillColor('#475569').font('Helvetica').fontSize(9.5)
      .text(`Class ${cls.className}${sec ? ` · Section ${sec.sectionName}` : ''} · ${students.length} students · ${tests.length} test${tests.length === 1 ? '' : 's'}, ${exams.length} exam${exams.length === 1 ? '' : 's'}`, 32, 48, { width: W, align: 'right' });
    doc.moveTo(32, 70).lineTo(32 + W, 70).lineWidth(1.4).strokeColor(blue).stroke();
  };
  header();

  const fixedW = 26 + 150 + 62 + 50 + 40; // # + name + total + % + grade
  const colW = cols.length ? Math.max(30, Math.min(64, (W - fixedW) / cols.length)) : 0;
  const nameW = W - (26 + 62 + 50 + 40) - colW * cols.length;
  const widths = [26, nameW, ...cols.map(() => colW), 62, 50, 40];
  const fs = cols.length > 14 ? 7.5 : cols.length > 9 ? 8.5 : 9.5;
  let y = 82;
  const rowH = 19;
  const drawRow = (cells, o = {}) => {
    if (o.fill) doc.rect(32, y, W, rowH).fill(o.fill);
    let x = 32;
    cells.forEach((c, i) => {
      doc.fillColor(o.colors?.[i] || o.color || '#0F172A').font(o.bold || i === 1 ? 'Helvetica-Bold' : 'Helvetica').fontSize(o.size || fs)
        .text(String(c), x + 3, y + 5.5, { width: widths[i] - 6, align: i === 1 ? 'left' : 'center', ellipsis: true, lineBreak: false });
      x += widths[i];
    });
    doc.moveTo(32, y + rowH).lineTo(32 + W, y + rowH).lineWidth(0.4).strokeColor('#E2E8F0').stroke();
    y += rowH;
  };
  const headRow = () => drawRow(['#', 'Student', ...cols.map((c) => `${c.code} /${c.total}`), 'Total', 'Avg %', 'Grade'], { fill: blue, color: '#FFFFFF', bold: true });
  headRow();

  const colSum = cols.map(() => ({ o: 0, t: 0 }));
  students.forEach((st, i) => {
    if (y > doc.page.height - 70) { doc.addPage(); header(); y = 82; headRow(); }
    let o = 0, t = 0;
    const colors = [];
    const vals = cols.map((c, ci) => {
      const v = cell.get(`${c.key}:${st._id}`);
      if (!v) return '—';
      o += v.absent ? 0 : v.obtained; t += v.total;
      colSum[ci].o += v.absent ? 0 : v.obtained; colSum[ci].t += v.total;
      if (v.absent) { colors[ci + 2] = '#DC2626'; return 'A'; }
      return String(v.obtained);
    });
    const pct = t ? Math.round((o / t) * 1000) / 10 : null;
    drawRow([
      st.rollNumber ? String(st.rollNumber).split('-').pop() : i + 1,
      st.studentName,
      ...vals,
      t ? `${o}/${t}` : '—',
      pct == null ? '—' : `${pct}%`,
      pct == null ? '—' : letterGrade(pct),
    ], { fill: i % 2 ? '#F8FAFC' : undefined, colors });
  });
  if (students.length) {
    if (y > doc.page.height - 70) { doc.addPage(); header(); y = 82; headRow(); }
    const ao = colSum.reduce((n, c) => n + c.o, 0), at = colSum.reduce((n, c) => n + c.t, 0);
    drawRow(['', 'Class average', ...colSum.map((c) => (c.t ? `${Math.round((c.o / c.t) * 100)}%` : '—')), '', at ? `${Math.round((ao / at) * 1000) / 10}%` : '—', at ? letterGrade((ao / at) * 100) : '—'], { fill: '#EAF2FD', bold: true });
  } else {
    doc.fillColor('#64748B').font('Helvetica').fontSize(10).text('No students take this subject in this class.', 32, y + 10, { width: W, align: 'center' });
    y += 30;
  }

  // Legend
  if (cols.length) {
    y += 10;
    if (y > doc.page.height - 60) { doc.addPage(); header(); y = 82; }
    doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(9).text('Key:', 32, y);
    const legend = cols.map((c) => `${c.code} = ${c.name} (${fmtDate(c.date)}, out of ${c.total})`).join('    ');
    doc.fillColor('#475569').font('Helvetica').fontSize(8.5).text(`${legend}    A = absent    — = no mark`, 58, y, { width: W - 26 });
  }
  doc.fillColor('#94A3B8').font('Helvetica').fontSize(8).text(`Generated on ${fmtDate(new Date())} · ${ACADEMY_BRAND.name}`, 32, doc.page.height - 40, { width: W, align: 'center' });
  doc.end();
  const fileName = `${subject.subjectName} - Class ${cls.className}${sec ? ` ${sec.sectionName}` : ''} report.pdf`;
  return { buffer: await done, filename: fileName };
}

module.exports = { getStudentSubjectReport, renderStudentSubjectReportPdf, renderClassSubjectReportPdf };
