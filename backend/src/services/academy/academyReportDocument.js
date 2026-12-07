const fs = require('fs');
const path = require('path');
const ExcelJS = require('exceljs');
const PDFDocument = require('pdfkit');
const { ACADEMY_BRAND, resolveLogoPath } = require('../../config/academyBrand');
const { formatDisplayDate, formatTimeInTz } = require('../../utils/schoolDay');

/** Helvetica/WinAnsi cannot draw ≈; prefer a system Unicode sans for table body text. */
let cachedUnicodeFontFiles;

function resolveUnicodeFontFiles() {
  if (cachedUnicodeFontFiles !== undefined) return cachedUnicodeFontFiles;
  const windir = process.env.WINDIR || 'C:\\Windows';
  const candidates = [
    {
      regular: path.join(windir, 'Fonts', 'arial.ttf'),
      bold: path.join(windir, 'Fonts', 'arialbd.ttf'),
    },
    {
      regular: path.join(windir, 'Fonts', 'segoeui.ttf'),
      bold: path.join(windir, 'Fonts', 'segoeuib.ttf'),
    },
    {
      regular: '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
      bold: '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
    },
  ];
  for (const c of candidates) {
    if (fs.existsSync(c.regular)) {
      cachedUnicodeFontFiles = c;
      return cachedUnicodeFontFiles;
    }
  }
  cachedUnicodeFontFiles = null;
  return null;
}

function pdfBodyFonts(doc) {
  if (doc._academyBodyFonts) return doc._academyBodyFonts;
  const files = resolveUnicodeFontFiles();
  if (files) {
    try {
      doc.registerFont('AcademySans', files.regular);
      doc.registerFont(
        'AcademySans-Bold',
        files.bold && fs.existsSync(files.bold) ? files.bold : files.regular
      );
      doc._academyBodyFonts = { regular: 'AcademySans', bold: 'AcademySans-Bold' };
      return doc._academyBodyFonts;
    } catch {
      /* fall through to Helvetica */
    }
  }
  doc._academyBodyFonts = { regular: 'Helvetica', bold: 'Helvetica-Bold' };
  return doc._academyBodyFonts;
}

/** Fallback when only Helvetica is available (≈ → ~ so it does not render as garbage). */
function toPdfSafeText(value) {
  return String(value ?? '')
    .replace(/\u2248/g, '~')
    .replace(/\u2026/g, '...')
    .replace(/\u2014/g, '-')
    .replace(/\u2013/g, '-');
}

function formatDate(value) {
  if (!value) return '';
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return '';
  return formatDisplayDate(dt);
}

function formatDateTime(value) {
  const dt = value instanceof Date ? value : new Date(value || Date.now());
  if (Number.isNaN(dt.getTime())) return '';
  return `${formatDate(dt)} ${formatTimeInTz(dt)}`;
}

function fitText(doc, text, width) {
  let t = String(text ?? '');
  if (!t) return '';
  if (doc.widthOfString(t) <= width) return t;
  while (t.length > 1 && doc.widthOfString(`${t}...`) > width) {
    t = t.slice(0, -1);
  }
  return `${t}...`;
}

/** Smallest font size that keeps the whole string inside `width` (never cuts it with "..."). */
function fontSizeToFit(doc, text, width, startSize, minSize = 2.5) {
  const t = String(text ?? '');
  let size = startSize;
  if (!t || !(width > 0)) return size;
  doc.fontSize(size);
  const full = doc.widthOfString(t);
  if (full <= width) return size;
  size = Math.max(minSize, Math.floor(((startSize * width) / full) * 20) / 20);
  doc.fontSize(size);
  const fitted = doc.widthOfString(t);
  if (fitted <= width) return size;
  return Math.max(2, Math.floor(((size * width) / fitted) * 20) / 20);
}

function pdfLine(doc, text, x, y, { width, align = 'left' } = {}) {
  const fonts = pdfBodyFonts(doc);
  const usingUnicode = fonts.regular !== 'Helvetica';
  const t = usingUnicode ? String(text ?? '') : toPdfSafeText(text);
  if (!t) return;
  let drawX = x;
  if (width && align !== 'left') {
    const tw = Math.min(doc.widthOfString(t), width);
    if (align === 'right') drawX = x + width - tw;
    else if (align === 'center') drawX = x + (width - tw) / 2;
  }
  doc.text(t, drawX, y, { lineBreak: false });
}

function drawPdfLetterhead(doc, brand, logoPath, options = {}) {
  const { width, height } = doc.page;
  const navy = brand.colors.navy;
  const gold = brand.colors.gold;
  const logoSize = options.logoSize || 64;
  const logoBox = logoSize + 10;
  const barH = Math.max(88, logoBox + 24);

  doc.save();
  doc.rect(0, 0, width, barH).fill(navy);
  doc.rect(0, barH, width, 4).fill(gold);

  if (logoPath) {
    try {
      const logoY = (barH - logoBox) / 2;
      doc.roundedRect(24, logoY, logoBox, logoBox, 6).fill(brand.colors.white);
      doc.image(logoPath, 28, logoY + 4, { fit: [logoSize, logoSize] });
    } catch {
      /* skip broken logo */
    }
  }

  const textLeft = logoPath ? 24 + logoBox + 14 : 32;
  const rightW = 188;
  const rightX = width - 32 - rightW;
  const textTop = Math.max(16, (barH - 46) / 2);

  doc.fillColor(brand.colors.white).font('Helvetica-Bold').fontSize(16);
  pdfLine(doc, brand.name, textLeft, textTop);
  doc.fillColor(gold).font('Helvetica-Oblique').fontSize(8);
  pdfLine(doc, brand.tagline.toUpperCase(), textLeft, textTop + 22);
  doc.fillColor('#C5D0DC').font('Helvetica').fontSize(8);
  pdfLine(doc, brand.legalName, textLeft, textTop + 36);

  doc.fillColor(brand.colors.white).font('Helvetica').fontSize(8);
  pdfLine(doc, brand.address, rightX, textTop, { width: rightW, align: 'right' });
  pdfLine(doc, brand.phones.join('  ·  '), rightX, textTop + 14, { width: rightW, align: 'right' });
  pdfLine(doc, brand.email, rightX, textTop + 28, { width: rightW, align: 'right' });
  doc.restore();

  doc.save();
  doc.rect(0, height - 28, width, 28).fill(navy);
  doc.rect(0, height - 32, width, 4).fill(gold);
  doc.restore();

  return barH + 4;
}

function drawPdfFooterText(doc, brand, confidentialLabel, meta, page, pages) {
  const { width, height } = doc.page;
  const y = height - 18;
  doc.fillColor(brand.colors.white).font('Helvetica').fontSize(7.5);
  pdfLine(doc, `${brand.name}  ·  ${confidentialLabel}`, 32, y);
  pdfLine(doc, `Page ${page} of ${pages}`, width / 2 - 40, y, { width: 80, align: 'center' });
  pdfLine(doc, `Generated ${formatDateTime(meta.generatedAt)}`, width / 2 + 40, y, {
    width: width / 2 - 72,
    align: 'right',
  });
}

function drawPdfTitle(doc, { title, filterLine, countLabel, extraLine }, brand, y) {
  const innerW = doc.page.width - 64;
  doc.fillColor(brand.colors.navy).font('Helvetica-Bold').fontSize(13);
  pdfLine(doc, title, 32, y);
  doc.fillColor(brand.colors.muted).font('Helvetica').fontSize(8.5);
  pdfLine(doc, filterLine, 32, y + 18, { width: innerW - 140 });
  doc.fillColor(brand.colors.navy).font('Helvetica-Bold').fontSize(8.5);
  pdfLine(doc, countLabel, 32, y + 18, { width: innerW, align: 'right' });
  if (extraLine) {
    doc.fillColor(brand.colors.muted).font('Helvetica').fontSize(8);
    pdfLine(doc, extraLine, 32, y + 32, { width: innerW });
    return y + 50;
  }
  return y + 38;
}

function colAlign(col) {
  return col.align || (col.key === 'serial' ? 'center' : 'left');
}

function formatPdfCellValue(col, value, { unicode = false } = {}) {
  if (value == null || value === '') return '';
  if (col.numFmt && typeof value === 'number') {
    return value.toLocaleString('en-PK');
  }
  const raw = String(value);
  return unicode ? raw : toPdfSafeText(raw);
}

function isPdfTotalRow(row) {
  if (row?._isTotal) return true;
  const label = String(row?.studentName || row?.name || row?.staff || '').toLowerCase();
  return label === 'total' || label === 'grand total';
}

/** Prefer salary/amount/total so pool breakdown totals align on Salary, not Tuition. */
function firstTotalAmountIdx(columns) {
  const preferred = columns.findIndex(
    (col) =>
      col.key === 'salary' ||
      col.key === 'amount' ||
      col.key === 'total' ||
      col.key === 'totalReceived' ||
      col.key === 'totalDue'
  );
  if (preferred >= 0) return preferred;
  const fmt = columns.findIndex((col) => col.numFmt);
  return fmt >= 0 ? fmt : Math.max(0, columns.length - 1);
}

/** Rough wrapped-line height so Concession / Month cells are not clipped in Excel. */
function estimateExcelRowHeight(row, columns) {
  let lines = 1;
  for (const col of columns) {
    if (!col?.wrap) continue;
    const text = String(row?.[col.key] ?? '').trim();
    if (!text) continue;
    const charsPerLine = Math.max(8, Math.floor((Number(col.excelWidth) || 12) * 1.15));
    lines = Math.max(lines, Math.ceil(text.length / charsPerLine));
  }
  return Math.min(72, Math.max(20, 12 + lines * 13));
}

function drawPdfColumnLines(
  doc,
  columns,
  startX,
  y,
  height,
  { plain = false, brand, outer = false, skipInnerBefore = 0 } = {}
) {
  const tableWidth = columns.reduce((sum, c) => sum + c.pdfWidth, 0);
  doc.save();
  if (plain) {
    doc.strokeColor('#222222').lineWidth(outer ? 0.9 : 0.35);
  } else {
    doc.strokeColor(brand.colors.line).lineWidth(0.35);
  }
  let x = startX;
  for (let i = 0; i <= columns.length; i += 1) {
    // skipInnerBefore: no divider lines inside a merged label cell (e.g. "Grand Total").
    if (!(i > 0 && i < skipInnerBefore)) doc.moveTo(x, y).lineTo(x, y + height).stroke();
    if (i < columns.length) x += columns[i].pdfWidth;
  }
  doc.moveTo(startX, y).lineTo(startX + tableWidth, y).stroke();
  doc.moveTo(startX, y + height).lineTo(startX + tableWidth, y + height).stroke();
  doc.restore();
}

function plainCellAlign(col) {
  if (col.align) return col.align;
  if (
    col.key === 'serial' ||
    col.key === 'className' ||
    col.key === 'feeType' ||
    col.key === 'paymentMethod' ||
    col.key === 'status' ||
    col.key === 'payType'
  ) {
    return 'center';
  }
  if (
    col.numFmt ||
    col.key === 'amount' ||
    col.key === 'total' ||
    col.key === 'tuition' ||
    col.key === 'pool' ||
    col.key === 'salary' ||
    col.key === 'students' ||
    col.key === 'sharePct' ||
    col.key === 'teacherPct' ||
    col.key === 'rate'
  ) {
    return 'right';
  }
  return 'left';
}

function drawPdfTableHeader(
  doc,
  columns,
  startX,
  y,
  brand,
  { plain = false, lightHeader = false, headerFill = null, fontSize: headerFontSizeOpt = null } = {}
) {
  const tableWidth = columns.reduce((sum, c) => sum + c.pdfWidth, 0);
  const headerPad = headerFill ? 2 : 3;
  const headerFontSize = headerFontSizeOpt || (plain ? (headerFill ? 6 : 7) : 7.5);
  doc.font('Helvetica-Bold').fontSize(headerFontSize);

  /** Yellow-header sheets: shrink a column's heading so no word is split across lines. */
  const colFontSize = columns.map((col) => {
    // Shrink a heading whose longest word would split (yellow headers, or a custom header size).
    if (!headerFill && !headerFontSizeOpt) return headerFontSize;
    const innerW = Math.max(8, col.pdfWidth - headerPad * 2);
    const longest = String(col.header || '')
      .split(/\s+/)
      .reduce((max, word) => Math.max(max, doc.fontSize(headerFontSize).widthOfString(word)), 0);
    if (longest <= innerW) return headerFontSize;
    return Math.max(4, Math.floor(((headerFontSize * innerW) / longest) * 10) / 10);
  });
  doc.fontSize(headerFontSize);

  let headerH = plain ? 22 : 20;
  if (plain) {
    columns.forEach((col, i) => {
      const innerW = Math.max(8, col.pdfWidth - headerPad * 2);
      doc.fontSize(colFontSize[i]);
      const textH = doc.heightOfString(String(col.header || ''), { width: innerW, align: 'center', lineGap: 0 });
      headerH = Math.max(headerH, Math.ceil(textH) + 8);
    });
  }

  doc.save();
  if (plain && headerFill) {
    doc.rect(startX, y, tableWidth, headerH).fill(headerFill);
    doc.fillColor('#111111').font('Helvetica-Bold').fontSize(headerFontSize);
  } else if (plain && lightHeader) {
    doc.rect(startX, y, tableWidth, headerH).fill('#FFFFFF');
    doc.fillColor('#111111').font('Helvetica-Bold').fontSize(headerFontSize);
  } else if (plain) {
    doc.rect(startX, y, tableWidth, headerH).fill('#3D3D3D');
    doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(headerFontSize);
  } else {
    doc.rect(startX, y, tableWidth, headerH).fill(brand.colors.navy);
    doc.fillColor(brand.colors.white).font('Helvetica-Bold').fontSize(headerFontSize);
  }

  let x = startX;
  columns.forEach((col, i) => {
    const innerW = Math.max(8, col.pdfWidth - headerPad * 2);
    const label = String(col.header || '');
    if (plain) {
      doc.fontSize(colFontSize[i]);
      const textH = doc.heightOfString(label, { width: innerW, align: 'center', lineGap: 0 });
      const textY = y + Math.max(4, (headerH - textH) / 2);
      doc.text(label, x + headerPad, textY, {
        width: innerW,
        align: 'center',
        lineBreak: true,
        lineGap: 0,
      });
    } else {
      pdfLine(doc, label, x + headerPad, y + 7, {
        width: innerW,
        align: colAlign(col),
      });
    }
    x += col.pdfWidth;
  });

  if (plain) {
    drawPdfColumnLines(doc, columns, startX, y, headerH, { plain: true, brand, outer: true });
  } else {
    doc.rect(startX, y + headerH, tableWidth, 2).fill(brand.colors.gold);
  }
  doc.restore();
  return y + (plain ? headerH : headerH + 2);
}

function pdfRowHeight(doc, columns, row, { minRowH = 16, pad = 4, fontSize = 7.5 } = {}) {
  const fonts = pdfBodyFonts(doc);
  const unicode = fonts.regular !== 'Helvetica';
  doc.font(fonts.regular).fontSize(fontSize);
  let rowH = minRowH;
  columns.forEach((col) => {
    const raw = formatPdfCellValue(col, row[col.key], { unicode });
    if (!raw) return;
    const innerW = Math.max(8, col.pdfWidth - pad * 2);
    if (col.wrap) {
      const textH = doc.heightOfString(raw, { width: innerW, lineGap: 0.5 });
      rowH = Math.max(rowH, textH + 10);
    }
  });
  return rowH;
}

function drawPdfRow(
  doc,
  columns,
  row,
  startX,
  y,
  zebra,
  brand,
  {
    plain = false,
    fontSize: fontSizeOpt,
    minRowH: minRowHOpt,
    fixedRowH,
    mergeTotalLabel = false,
    /** Extra font size (pt) for the Grand Total row — opt-in per report. */
    totalRowBoost = 0,
    pad: padOpt,
  } = {}
) {
  const tableWidth = columns.reduce((sum, c) => sum + c.pdfWidth, 0);
  const pad = padOpt ?? 4;
  const totalRow = isPdfTotalRow(row);
  const boost = totalRow ? Number(totalRowBoost) || 0 : 0;
  const fontSize = (fontSizeOpt ?? (plain ? 7 : 7.5)) + boost;
  const defaultMin = totalRow ? 20 : 17;
  const minRowH = (minRowHOpt ?? defaultMin) + boost * 2;
  const rowH =
    fixedRowH != null
      ? fixedRowH
      : Math.max(pdfRowHeight(doc, columns, row, { minRowH, pad, fontSize }), minRowH);

  doc.save();
  if (plain && totalRow) {
    doc.rect(startX, y, tableWidth, rowH).fill('#E8E8E8');
  } else if (zebra) {
    doc.rect(startX, y, tableWidth, rowH).fill(plain ? '#F7F7F7' : brand.colors.zebra);
  }
  doc.restore();

  const fonts = pdfBodyFonts(doc);
  const unicode = fonts.regular !== 'Helvetica';
  const textColor = plain ? '#111111' : '#1A2A3A';
  doc.fillColor(textColor).font(totalRow ? fonts.bold : fonts.regular).fontSize(fontSize);

  if (plain && totalRow) {
    const firstAmountIdx = firstTotalAmountIdx(columns);
    const labelWidth = columns.slice(0, firstAmountIdx).reduce((sum, c) => sum + c.pdfWidth, 0);
    if (labelWidth > 0) {
      const labelInner = Math.max(8, labelWidth - pad * 2);
      let labelSize = fontSize;
      doc.fontSize(labelSize);
      if (doc.widthOfString('Grand Total') > labelInner) {
        labelSize = fontSizeToFit(doc, 'Grand Total', labelInner, labelSize);
        doc.fontSize(labelSize);
      }
      pdfLine(doc, 'Grand Total', startX + pad, y + (rowH - labelSize) / 2, {
        width: labelInner,
        // A merged label cell reads best centred; the default stays right-aligned.
        align: mergeTotalLabel ? 'center' : 'right',
      });
      doc.fontSize(fontSize);
    }
    let x = startX;
    columns.forEach((col, idx) => {
      if (idx >= firstAmountIdx) {
        const raw = formatPdfCellValue(col, row[col.key], { unicode });
        const innerW = Math.max(8, col.pdfWidth - pad * 2);
        let size = fontSize + (Number(col.sizeBoost) || 0);
        doc.fontSize(size);
        if (col.shrinkToFit) {
          size = fontSizeToFit(doc, raw, innerW, size);
          doc.fontSize(size);
        }
        pdfLine(doc, col.shrinkToFit ? raw : fitText(doc, raw, innerW), x + pad, y + (rowH - size) / 2, {
          width: innerW,
          align: plainCellAlign(col),
        });
        doc.fontSize(fontSize);
      }
      x += col.pdfWidth;
    });
  } else {
    let x = startX;
    // Fixed-height (fit-one-page) rows must stay single-line — wrapping overlaps the next row.
    const allowWrap = fixedRowH == null;
    columns.forEach((col) => {
      const raw = formatPdfCellValue(col, row[col.key], { unicode });
      const innerW = Math.max(8, col.pdfWidth - pad * 2);
      const align = plain ? plainCellAlign(col) : colAlign(col);
      if (allowWrap && col.wrap && raw) {
        const textH = doc.heightOfString(raw, { width: innerW, lineGap: 0.5 });
        const textY = y + Math.max(3, (rowH - textH) / 2);
        doc.text(raw, x + pad, textY, { width: innerW, lineBreak: true, align, lineGap: 0.5 });
      } else if (raw && (col.bold || col.sizeBoost)) {
        // Opt-in emphasis (e.g. money columns): bold and/or a slightly larger size.
        let cellSize = fontSize + (Number(col.sizeBoost) || 0);
        doc.font(col.bold ? fonts.bold : fonts.regular).fontSize(cellSize);
        if (col.shrinkToFit) {
          cellSize = fontSizeToFit(doc, raw, innerW, cellSize);
          doc.fontSize(cellSize);
        }
        pdfLine(doc, col.shrinkToFit ? raw : fitText(doc, raw, innerW), x + pad, y + (rowH - cellSize) / 2, { width: innerW, align });
        doc.font(fonts.regular).fontSize(fontSize);
      } else if (col.shrinkToFit && raw && doc.widthOfString(raw) > innerW) {
        // Opt-in: shrink the font so the full value shows instead of "...".
        const size = fontSizeToFit(doc, raw, innerW, fontSize);
        doc.fontSize(size);
        pdfLine(doc, raw, x + pad, y + (rowH - size) / 2, { width: innerW, align });
        doc.fontSize(fontSize);
      } else {
        pdfLine(doc, fitText(doc, raw, innerW), x + pad, y + (rowH - fontSize) / 2, {
          width: innerW,
          align,
        });
      }
      x += col.pdfWidth;
    });
  }
  if (plain) {
    drawPdfColumnLines(doc, columns, startX, y, rowH, {
      plain: true,
      brand,
      outer: true,
      skipInnerBefore: mergeTotalLabel && totalRow ? firstTotalAmountIdx(columns) : 0,
    });
    if (totalRow) {
      doc.save();
      doc.strokeColor('#111111').lineWidth(1.1);
      doc.moveTo(startX, y).lineTo(startX + tableWidth, y).stroke();
      doc.moveTo(startX, y + rowH).lineTo(startX + tableWidth, y + rowH).stroke();
      doc.restore();
    }
  } else {
    doc.save();
    doc.strokeColor(brand.colors.line).lineWidth(0.4);
    doc.moveTo(startX, y + rowH).lineTo(startX + tableWidth, y + rowH).stroke();
    doc.restore();
  }
  return y + rowH;
}

/** Classic college-style letterhead: centered logo + academy name, tagline, and contact info. */
function drawPdfLetterheadPlain(doc, brand, logoPath, sizes = {}) {
  const { width } = doc.page;
  const top = 12;
  const logoSize = 54;
  const gap = 12;
  const nameSize = sizes.nameSize ?? 15;
  const tagSize = sizes.tagSize ?? 8;
  const contactSize = sizes.contactSize ?? 7.5;
  const legalSize = sizes.legalSize ?? 7;

  doc.font('Helvetica-Bold').fontSize(nameSize);
  const nameW = doc.widthOfString(brand.name || '');
  doc.font('Helvetica-Oblique').fontSize(tagSize);
  const tagW = brand.tagline ? doc.widthOfString(brand.tagline) : 0;
  const contactBits = [
    brand.address,
    Array.isArray(brand.phones) ? brand.phones.join('  ·  ') : brand.phones,
    brand.email,
  ].filter(Boolean);
  const contactLine = contactBits.join('  |  ');
  doc.font('Helvetica').fontSize(contactSize);
  const contactW = contactLine ? doc.widthOfString(contactLine) : 0;
  doc.font('Helvetica').fontSize(legalSize);
  const legalW =
    brand.legalName && brand.legalName !== brand.name ? doc.widthOfString(brand.legalName) : 0;

  const textBlockW = Math.max(nameW, tagW, contactW, legalW);
  const blockW = logoPath ? logoSize + gap + textBlockW : textBlockW;
  const blockX = (width - blockW) / 2;
  const textLeft = logoPath ? blockX + logoSize + gap : blockX;

  if (logoPath) {
    try {
      doc.image(logoPath, blockX, top, { fit: [logoSize, logoSize] });
    } catch {
      /* skip broken logo */
    }
  }

  doc.fillColor('#111111').font('Helvetica-Bold').fontSize(nameSize);
  pdfLine(doc, brand.name, textLeft, top + 2);

  if (brand.tagline) {
    doc.fillColor('#555555').font('Helvetica-Oblique').fontSize(tagSize);
    pdfLine(doc, brand.tagline, textLeft, top + 20);
  }

  if (contactLine) {
    doc.fillColor('#444444').font('Helvetica').fontSize(contactSize);
    pdfLine(doc, contactLine, textLeft, top + 34);
  }

  if (brand.legalName && brand.legalName !== brand.name) {
    doc.fillColor('#666666').font('Helvetica').fontSize(legalSize);
    pdfLine(doc, brand.legalName, textLeft, top + 46);
    return top + Math.max(logoSize, 56) + 6;
  }

  return top + Math.max(logoSize, 44) + 6;
}

function drawPdfTitlePlain(
  doc,
  { title, filterLine, countLabel, extraLine, sessionLabel, leftFilter, rightFilter, centerFilter, titleSize = 11, filterSize = 7.5 },
  y
) {
  const { width } = doc.page;
  const left = 36;
  const right = width - 36;
  const innerW = right - left;
  let cursor = y;

  // Subtle rule under letterhead
  doc.save();
  doc.strokeColor('#C8C8C8').lineWidth(0.6);
  doc.moveTo(left, cursor).lineTo(right, cursor).stroke();
  doc.restore();
  cursor += 10;

  if (sessionLabel) {
    doc.fillColor('#333333').font('Helvetica-Bold').fontSize(9);
    const sessionText = `Session: ${sessionLabel}`;
    const sw = doc.widthOfString(sessionText);
    pdfLine(doc, sessionText, (width - sw) / 2, cursor);
    cursor += 14;
  }

  const boxTitle = String(title || '').trim();
  doc.font('Helvetica-Bold').fontSize(titleSize);
  const titleW = doc.widthOfString(boxTitle);
  const boxPadX = 16;
  const boxH = Math.max(18, titleSize + 8);
  const boxPadY = (boxH - titleSize) / 2;
  const boxW = titleW + boxPadX * 2;
  const boxX = (width - boxW) / 2;
  doc.save();
  doc.strokeColor('#222222').lineWidth(1);
  doc.rect(boxX, cursor, boxW, boxH).stroke();
  doc.restore();
  doc.fillColor('#111111');
  pdfLine(doc, boxTitle, boxX + boxPadX, cursor + boxPadY);
  cursor += boxH + 12;

  const leftText = leftFilter || filterLine || '';
  const centerText = centerFilter || '';
  const rightText = rightFilter || '';
  doc.fillColor('#555555').font('Helvetica-Bold').fontSize(filterSize);
  if (leftText) pdfLine(doc, leftText, left, cursor, { width: innerW * 0.32 });
  if (centerText) {
    doc.fillColor('#111111').font('Helvetica-Bold').fontSize(filterSize);
    pdfLine(doc, centerText, left, cursor, { width: innerW, align: 'center' });
    doc.fillColor('#555555').font('Helvetica-Bold').fontSize(filterSize);
  } else if (countLabel && !centerText) {
    pdfLine(doc, countLabel, left, cursor, { width: innerW, align: 'center' });
  }
  if (rightText) pdfLine(doc, rightText, left, cursor, { width: innerW, align: 'right' });
  cursor += 10;

  if (extraLine) {
    doc.fillColor('#666666').font('Helvetica').fontSize(7);
    pdfLine(doc, extraLine, left, cursor, { width: innerW });
    cursor += 10;
  }

  return cursor;
}

function drawPdfFooterTextPlain(doc, brand, confidentialLabel, meta, page, pages, fontSize = 7) {
  const { width, height } = doc.page;
  const left = 36;
  const right = width - 36;
  const lineY = height - 28;

  doc.save();
  doc.strokeColor('#222222').lineWidth(0.7);
  doc.moveTo(left, lineY).lineTo(right, lineY).stroke();
  doc.restore();

  const y = height - 18;
  doc.fillColor('#333333').font('Helvetica').fontSize(fontSize);
  pdfLine(doc, `Dated: ${formatDateTime(meta.generatedAt)}`, left, y);
  pdfLine(doc, `${brand.name}`, left, y, { width: right - left, align: 'center' });
  pdfLine(doc, `Page ${page} of ${pages}`, left, y, { width: right - left, align: 'right' });
}

/**
 * Opt-in (autoFitColumns): size every column from its real content so nothing is cut
 * with "..." and every cell uses the SAME font size. Wrap columns may use 2+ lines
 * (never splitting a word). If the table is still too wide, the whole table steps
 * down one font size at a time — never a single cell.
 */
const AUTO_FIT_PAD = 2.5;

function autoFitPdfColumns(
  doc,
  columns,
  rows,
  usableWidth,
  { pad = 4, startSize = 7, minSize = 5, headerSize = 7, totalRowBoost = 0 } = {}
) {
  const fonts = pdfBodyFonts(doc);
  const unicode = fonts.regular !== 'Helvetica';
  let boost = true;
  const measure = (size) =>
    columns.map((col) => {
      let minW = 0;
      let fullW = 0;
      // Headings are drawn at a fixed size; they may break at spaces and hyphens only.
      doc.font('Helvetica-Bold').fontSize(headerSize);
      String(col.header || '')
        .split(/\s+|(?<=-)/)
        .forEach((w) => {
          minW = Math.max(minW, doc.widthOfString(w));
        });
      rows.forEach((row) => {
        const raw = formatPdfCellValue(col, row[col.key], { unicode });
        if (!raw) return;
        const rowBoost = isPdfTotalRow(row) ? Number(totalRowBoost) || 0 : 0;
        doc
          .font(isPdfTotalRow(row) || col.bold ? fonts.bold : fonts.regular)
          .fontSize(size + rowBoost + (boost ? Number(col.sizeBoost) || 0 : 0));
        const w = doc.widthOfString(raw);
        fullW = Math.max(fullW, w);
        if (col.wrap) {
          raw.split(/\s+/).forEach((word) => {
            minW = Math.max(minW, doc.widthOfString(word));
          });
        } else {
          minW = Math.max(minW, w);
        }
      });
      fullW = Math.max(fullW, minW);
      const extra = Number(col.autoFitExtra) || 0;
      return { min: Math.ceil(minW + pad * 2 + 1 + extra), full: Math.ceil(fullW + pad * 2 + 1 + extra) };
    });

  let size = startSize;
  let m = measure(size);
  while (size > minSize && m.reduce((a, c) => a + c.min, 0) > usableWidth) {
    size -= 0.25;
    m = measure(size);
  }
  const totalMin = () => m.reduce((a, c) => a + c.min, 0);
  // Still too wide: first drop the extra size on emphasised columns…
  if (totalMin() > usableWidth) {
    boost = false;
    m = measure(size);
  }
  let widths = m.map((c) => c.min);
  let squeezed = false;
  // …then, as a last resort, scale every column down to the page width.
  if (totalMin() > usableWidth) {
    // Keep wrapped text columns wide enough for their longest word; squeeze the rest.
    const wrapW = columns.reduce((a, c, i) => a + (c.wrap ? widths[i] : 0), 0);
    const otherW = totalMin() - wrapW;
    const k = Math.max(0.3, (usableWidth - wrapW) / Math.max(1, otherW));
    widths = widths.map((w, i) => (columns[i].wrap ? w : w * k));
    squeezed = true;
  }
  let spare = usableWidth - widths.reduce((a, b) => a + b, 0);
  // First let wrapped columns grow toward one line, then share what is left evenly.
  if (spare > 0) {
    columns.forEach((col, i) => {
      if (!col.wrap || col.autoFitNoGrow || spare <= 0) return;
      const add = Math.min(spare, m[i].full - widths[i]);
      if (add > 0) {
        widths[i] += add;
        spare -= add;
      }
    });
  }
  if (spare > 0) {
    const growable = columns.map((c, i) => (c.autoFitNoGrow ? -1 : i)).filter((i) => i >= 0);
    const each = spare / Math.max(1, growable.length);
    growable.forEach((i) => {
      widths[i] += each;
    });
  }
  const fitted = columns.map((col, i) => ({
    ...col,
    pdfWidth: widths[i],
    ...(boost ? {} : { sizeBoost: 0 }),
    ...(squeezed ? { shrinkToFit: true } : {}),
  }));
  const sum = fitted.reduce((a, c) => a + c.pdfWidth, 0);
  fitted[fitted.length - 1].pdfWidth += usableWidth - sum;
  return { columns: fitted, fontSize: size };
}

function scalePdfColumns(columns, usableWidth, plain) {
  let scaled = columns;
  const rawWidth = columns.reduce((sum, c) => sum + (Number(c.pdfWidth) || 0), 0);
  if (plain && rawWidth > 0) {
    const scale = usableWidth / rawWidth;
    scaled = columns.map((c) => ({
      ...c,
      pdfWidth: Math.max(18, Math.floor((Number(c.pdfWidth) || 0) * scale)),
    }));
    const scaledSum = scaled.reduce((sum, c) => sum + c.pdfWidth, 0);
    scaled[scaled.length - 1].pdfWidth += usableWidth - scaledSum;
  }
  return scaled;
}

async function renderBrandedPdf({
  title,
  subject,
  confidentialLabel,
  columns,
  rows,
  meta = {},
  emptyMessage = 'No records match the selected filters.',
  plain = false,
  additionalSections = [],
  layout = 'landscape',
  fitOnePage = false,
  lightHeader = false,
  headerFill = null,
  autoFitColumns = false,
  mergeTotalLabel = false,
  totalRowBoost = 0,
  /** Opt-in larger table: body / header font size (pt) and minimum row height. */
  tableFontSize = null,
  tableHeaderFontSize = null,
  tableRowHeight = null,
  /** Draw additionalSections under the previous table when they fit (else a new page). */
  sectionsOnSamePage = false,
}) {
  const brand = ACADEMY_BRAND;
  const logoPath = resolveLogoPath();
  const reportMeta = { ...meta, generatedAt: meta.generatedAt || new Date() };
  const pageLayout = layout === 'portrait' ? 'portrait' : 'landscape';

  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: 'A4',
        layout: pageLayout,
        margin: plain ? 36 : 32,
        bufferPages: true,
        info: {
          Title: `${title} — ${brand.name}`,
          Author: brand.name,
          Subject: subject || title,
          Creator: brand.legalName,
        },
      });
      const chunks = [];
      doc.on('data', (c) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const pageMargin = plain ? 36 : 32;
      const usableWidth = doc.page.width - pageMargin * 2;
      const startX = pageMargin;
      const bottomLimit = () => doc.page.height - (plain ? 42 : 44);

      const startTablePage = (pageTitle, pageMeta, scaledColumns) => {
        const pageCountLabel =
          pageMeta.countLabel || `${(pageMeta._rowCount ?? 0)} record${(pageMeta._rowCount ?? 0) === 1 ? '' : 's'}`;
        let nextY;
        if (plain) {
          nextY = drawPdfLetterheadPlain(doc, brand, logoPath);
          nextY = drawPdfTitlePlain(
            doc,
            {
              title: pageTitle,
              filterLine: pageMeta.filterLine || '',
              countLabel: pageCountLabel,
              extraLine: pageMeta.extraLine,
              sessionLabel: pageMeta.sessionLabel || '',
              leftFilter: pageMeta.leftFilter || '',
              centerFilter: pageMeta.centerFilter || '',
              rightFilter: pageMeta.rightFilter || '',
            },
            nextY
          );
        } else {
          const letterheadBottom = drawPdfLetterhead(doc, brand, logoPath, { logoSize: 64 });
          nextY = drawPdfTitle(
            doc,
            {
              title: pageTitle,
              filterLine: pageMeta.filterLine || '',
              countLabel: pageCountLabel,
              extraLine: pageMeta.extraLine,
            },
            brand,
            letterheadBottom + 12
          );
        }
        return drawPdfTableHeader(doc, scaledColumns, startX, nextY, brand, {
          plain,
          lightHeader,
          headerFill,
          fontSize: tableHeaderFontSize,
        });
      };

      /** Filter line (left · centre · right) + table header, drawn below an earlier table. */
      const startContinuedTable = (pageMeta, scaledColumns, top) => {
        const innerW = usableWidth;
        let cursor = top;
        doc.fillColor('#555555').font('Helvetica-Bold').fontSize(7.5);
        if (pageMeta.leftFilter) pdfLine(doc, pageMeta.leftFilter, startX, cursor, { width: innerW * 0.32 });
        if (pageMeta.centerFilter) {
          doc.fillColor('#111111').font('Helvetica-Bold').fontSize(8);
          pdfLine(doc, pageMeta.centerFilter, startX, cursor, { width: innerW, align: 'center' });
          doc.fillColor('#555555').font('Helvetica-Bold').fontSize(7.5);
        }
        if (pageMeta.rightFilter) pdfLine(doc, pageMeta.rightFilter, startX, cursor, { width: innerW, align: 'right' });
        cursor += 12;
        return drawPdfTableHeader(doc, scaledColumns, startX, cursor, brand, {
          plain,
          lightHeader,
          headerFill,
          fontSize: tableHeaderFontSize,
        });
      };

      /** Rough height of a whole table (filter line + header + rows) for the same-page check. */
      const estimateTableHeight = (tableRows) => {
        const rowH = tableRowHeight || 17;
        const boost = Number(totalRowBoost) || 0;
        const rowsH = (tableRows || []).reduce(
          (n, r) => n + (isPdfTotalRow(r) ? Math.max(rowH, 20) + boost * 2 : rowH),
          0
        );
        return 12 + 40 + rowsH;
      };

      const drawTable = (pageTitle, pageMeta, tableColumns, tableRows, emptyMsg, continueY = null) => {
        let scaledColumns;
        let autoFontSize = null;
        if (autoFitColumns && tableRows.length) {
          const fit = autoFitPdfColumns(doc, tableColumns, tableRows, usableWidth, {
            // Bigger text: start large, use tighter cell padding, and stop at a readable minimum.
            pad: AUTO_FIT_PAD,
            startSize: tableFontSize || 9,
            minSize: 6.5,
            headerSize: tableHeaderFontSize || (plain ? (headerFill ? 6 : 7) : 7.5),
            totalRowBoost: Number(totalRowBoost) || 0,
          });
          scaledColumns = fit.columns;
          autoFontSize = fit.fontSize;
        } else {
          scaledColumns = scalePdfColumns(tableColumns, usableWidth, plain);
        }
        const tableWidth = scaledColumns.reduce((sum, c) => sum + c.pdfWidth, 0);
        const sectionMeta = { ...pageMeta, _rowCount: tableRows.length };
        let y =
          continueY != null
            ? startContinuedTable(sectionMeta, scaledColumns, continueY)
            : startTablePage(pageTitle, sectionMeta, scaledColumns);
        if (tableRows.length === 0) {
          doc.fillColor(plain ? '#444444' : brand.colors.muted).font('Helvetica-Oblique').fontSize(10);
          pdfLine(doc, emptyMsg || emptyMessage, startX, y + 16, {
            width: tableWidth,
            align: 'center',
          });
          return y + 32;
        }

        let rowOpts =
          autoFontSize != null ? { plain, fontSize: autoFontSize, pad: AUTO_FIT_PAD } : { plain };
        if (mergeTotalLabel) rowOpts.mergeTotalLabel = true;
        if (totalRowBoost) rowOpts.totalRowBoost = totalRowBoost;
        if (tableFontSize && autoFontSize == null) rowOpts.fontSize = tableFontSize;
        if (tableRowHeight) rowOpts.minRowH = tableRowHeight;
        // Fit one page only while rows stay readable; otherwise spill to page 2 with wrapping.
        let useFitOnePage = fitOnePage;
        if (fitOnePage) {
          const available = Math.max(80, bottomLimit() - y);
          const n = Math.max(1, tableRows.length);
          let fontSize = plain ? 7 : 7.5;
          let fixedRowH = Math.floor(available / n);
          if (fixedRowH < 10) {
            // Too many rows for a readable single page — use normal multi-page layout.
            useFitOnePage = false;
          } else {
            if (fixedRowH < 12) fontSize = 5.5;
            else if (fixedRowH < 14) fontSize = 6;
            else if (fixedRowH > 18) fixedRowH = 18;
            rowOpts = { plain, fontSize, minRowH: fixedRowH, fixedRowH };
          }
        }

        tableRows.forEach((row, idx) => {
          if (!useFitOnePage) {
            const nextRowH = pdfRowHeight(doc, scaledColumns, row, {
              pad: autoFontSize != null ? AUTO_FIT_PAD : 4,
              minRowH: tableRowHeight || (isPdfTotalRow(row) ? 18 : 16),
              ...(autoFontSize != null
                ? { fontSize: autoFontSize }
                : tableFontSize
                  ? { fontSize: tableFontSize }
                  : {}),
            });
            if (y + nextRowH > bottomLimit()) {
              doc.addPage();
              y = startTablePage(pageTitle, sectionMeta, scaledColumns);
            }
          }
          const zebra = idx % 2 === 1 && !isPdfTotalRow(row);
          y = drawPdfRow(doc, scaledColumns, row, startX, y, zebra, brand, rowOpts);
        });
        return y;
      };

      let lastY = drawTable(title, meta, columns, rows, emptyMessage);

      (Array.isArray(additionalSections) ? additionalSections : []).forEach((section) => {
        if (!section?.columns?.length) return;
        const sectionRows = section.rows || [];
        const gap = 18;
        const fitsHere =
          sectionsOnSamePage &&
          lastY + gap + estimateTableHeight(sectionRows) <= bottomLimit();
        if (!fitsHere) doc.addPage();
        lastY = drawTable(
          section.title || title,
          { ...meta, ...(section.meta || {}) },
          section.columns,
          sectionRows,
          section.emptyMessage || 'No detail rows for the selected filters.',
          fitsHere ? lastY + gap : null
        );
      });

      const range = doc.bufferedPageRange();
      for (let i = 0; i < range.count; i += 1) {
        doc.switchToPage(range.start + i);
        if (plain) {
          drawPdfFooterTextPlain(doc, brand, confidentialLabel, reportMeta, i + 1, range.count);
        } else {
          drawPdfFooterText(doc, brand, confidentialLabel, reportMeta, i + 1, range.count);
        }
      }
      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

function populateExcelSheet(workbook, {
  title,
  sheetName,
  confidentialLabel,
  columns,
  rows,
  meta = {},
  plain = false,
  brand,
  layout = 'landscape',
  fitOnePage = false,
  lightHeader = false,
  headerFill = null,
  totalRowBoost = 0,
}) {
  const headerRows = plain ? 6 : 6;
  const headerFillArgb = headerFill
    ? `FF${String(headerFill).replace('#', '').toUpperCase().slice(-6)}`
    : null;
  const orientation = layout === 'portrait' ? 'portrait' : 'landscape';
  const sheet = workbook.addWorksheet(sheetName || 'Report', {
    pageSetup: {
      paperSize: 9,
      orientation,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: fitOnePage ? 1 : 0,
      margins: { left: 0.45, right: 0.45, top: 0.5, bottom: 0.55, header: 0.2, footer: 0.25 },
    },
    views: [{ state: 'frozen', ySplit: headerRows, showGridLines: false }],
  });

  sheet.columns = columns.map((c) => ({
    key: c.key,
    width: Math.max(Number(c.excelWidth) || 10, c.wrap ? 14 : 8),
  }));
  const lastCol = columns.length;
  const merge = (r1, r2 = r1) => sheet.mergeCells(r1, 1, r2, lastCol);
  const countLabel = meta.countLabel || `${rows.length} record${rows.length === 1 ? '' : 's'}`;
  const navy = 'FF0E2A4E';
  const gold = 'FFE8A317';
  const muted = 'FF5A6A7A';
  const zebra = 'FFF6F8FB';
  const thinNavy = { style: 'thin', color: { argb: navy } };
  const thinLine = { style: 'thin', color: { argb: 'FFD0D7E2' } };
  const gridBorder = { top: thinLine, bottom: thinLine, left: thinLine, right: thinLine };
  const headerBorder = {
    top: thinNavy,
    left: thinNavy,
    right: thinNavy,
    bottom: { style: 'medium', color: { argb: gold } },
  };

  if (plain) {
    sheet.getRow(1).height = 30;
    sheet.getRow(2).height = 16;
    sheet.getRow(3).height = 14;
    sheet.getRow(4).height = 22;
    sheet.getRow(5).height = 18;

    merge(1);
    const heading = sheet.getCell(1, 1);
    heading.value = brand.name;
    heading.font = { name: 'Calibri', size: 18, bold: true, color: { argb: navy } };
    heading.alignment = { vertical: 'middle', horizontal: 'center' };

    merge(2);
    const session = sheet.getCell(2, 1);
    session.value = meta.sessionLabel ? `Session: ${meta.sessionLabel}` : brand.tagline || '';
    session.font = {
      name: 'Calibri',
      size: 11,
      bold: Boolean(meta.sessionLabel),
      italic: !meta.sessionLabel,
      color: { argb: meta.sessionLabel ? navy : gold },
    };
    session.alignment = { vertical: 'middle', horizontal: 'center' };

    merge(3);
    const contact = sheet.getCell(3, 1);
    const contactBits = [
      brand.address,
      Array.isArray(brand.phones) ? brand.phones.join('  ·  ') : brand.phones,
      brand.email,
    ].filter(Boolean);
    contact.value = contactBits.join('  |  ');
    contact.font = { name: 'Calibri', size: 8, color: { argb: muted } };
    contact.alignment = { vertical: 'middle', horizontal: 'center' };

    merge(4);
    const titleCell = sheet.getCell(4, 1);
    titleCell.value = title;
    titleCell.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
    titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: navy } };
    titleCell.alignment = { vertical: 'middle', horizontal: 'center' };
    titleCell.border = {
      top: thinNavy,
      left: thinNavy,
      right: thinNavy,
      bottom: { style: 'medium', color: { argb: gold } },
    };

    // Filter strip: left | center | right across the sheet width
    const leftText = meta.leftFilter || '';
    const centerText = meta.centerFilter || countLabel || '';
    const rightText = meta.rightFilter || meta.filterLine || '';
    const leftCols = Number(meta.filterLeftCols);
    const rightCols = Number(meta.filterRightCols);
    const leftEnd =
      Number.isFinite(leftCols) && leftCols > 0
        ? Math.min(lastCol - 1, Math.max(1, Math.floor(leftCols)))
        : Math.max(1, Math.floor(lastCol / 3));
    const midEnd =
      Number.isFinite(rightCols) && rightCols > 0
        ? Math.max(leftEnd + 1, lastCol - Math.max(1, Math.floor(rightCols)))
        : Math.max(leftEnd + 1, Math.floor((2 * lastCol) / 3));
    const filterFill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF3F6FA' } };
    const filterFont = { name: 'Calibri', size: 9, bold: true, color: { argb: navy } };
    const applyFilterBand = (start, end, value, align) => {
      if (end > start) sheet.mergeCells(5, start, 5, end);
      const cell = sheet.getCell(5, start);
      cell.value = value;
      cell.font = filterFont;
      cell.fill = filterFill;
      cell.alignment = { vertical: 'middle', horizontal: align, wrapText: true };
      for (let c = start; c <= end; c += 1) {
        const band = sheet.getCell(5, c);
        band.fill = filterFill;
        band.border = {
          top: thinLine,
          bottom: thinNavy,
          left: c === 1 ? thinNavy : { style: 'hair', color: { argb: 'FFD0D7E2' } },
          right: c === lastCol ? thinNavy : { style: 'hair', color: { argb: 'FFD0D7E2' } },
        };
      }
    };
    applyFilterBand(1, leftEnd, leftText, 'left');
    applyFilterBand(leftEnd + 1, midEnd, centerText, 'center');
    applyFilterBand(midEnd + 1, lastCol, rightText, 'right');

    const headerRow = sheet.getRow(6);
    headerRow.height = 24;
    if (headerFillArgb) {
      // Category headings wrap like the paper sheet; give them room.
      const lines = columns.reduce((max, col) => {
        const perLine = Math.max(6, Math.floor((Number(col.excelWidth) || 10) * 1.1));
        return Math.max(max, Math.ceil(String(col.header || '').length / perLine));
      }, 1);
      headerRow.height = Math.max(24, lines * 13 + 6);
    }
    columns.forEach((col, i) => {
      const cell = headerRow.getCell(i + 1);
      cell.value = col.header;
      cell.font = {
        name: 'Calibri',
        size: 10,
        bold: true,
        color: { argb: headerFillArgb ? 'FF111111' : lightHeader ? navy : 'FFFFFFFF' },
      };
      cell.fill = headerFillArgb
        ? { type: 'pattern', pattern: 'solid', fgColor: { argb: headerFillArgb } }
        : lightHeader
          ? { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFFFF' } }
          : { type: 'pattern', pattern: 'solid', fgColor: { argb: navy } };
      cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      cell.border = headerFillArgb
        ? {
            top: { style: 'thin', color: { argb: 'FF222222' } },
            bottom: { style: 'thin', color: { argb: 'FF222222' } },
            left: { style: 'thin', color: { argb: 'FF222222' } },
            right: { style: 'thin', color: { argb: 'FF222222' } },
          }
        : lightHeader
          ? gridBorder
          : headerBorder;
    });
  } else {
    sheet.getRow(1).height = 22;
    sheet.getRow(2).height = 16;
    sheet.getRow(3).height = 16;
    sheet.getRow(4).height = 16;
    sheet.getRow(5).height = 8;

    merge(1);
    const heading = sheet.getCell(1, 1);
    heading.value = brand.name.toUpperCase();
    heading.font = { name: 'Calibri', size: 18, bold: true, color: { argb: navy } };
    heading.alignment = { vertical: 'middle', horizontal: 'center' };

    merge(2);
    const tag = sheet.getCell(2, 1);
    tag.value = brand.tagline;
    tag.font = { name: 'Calibri', size: 10, italic: true, color: { argb: gold } };
    tag.alignment = { vertical: 'middle', horizontal: 'center' };

    merge(3);
    const contact = sheet.getCell(3, 1);
    contact.value = `${brand.address}  ·  ${brand.phones.join(' / ')}  ·  ${brand.email}`;
    contact.font = { name: 'Calibri', size: 9, color: { argb: muted } };
    contact.alignment = { vertical: 'middle', horizontal: 'center' };

    merge(4);
    const subtitle = sheet.getCell(4, 1);
    subtitle.value = [title, meta.filterLine, `Generated ${formatDateTime(meta.generatedAt)}`, countLabel]
      .filter(Boolean)
      .join('  ·  ');
    subtitle.font = { name: 'Calibri', size: 9, color: { argb: navy } };
    subtitle.alignment = { vertical: 'middle', horizontal: 'center' };

    const headerRow = sheet.getRow(6);
    headerRow.height = 20;
    columns.forEach((col, i) => {
      const cell = headerRow.getCell(i + 1);
      cell.value = col.header;
      cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: navy } };
      cell.alignment = { vertical: 'middle', horizontal: colAlign(col) };
      cell.border = {
        top: thinNavy,
        bottom: { style: 'thin', color: { argb: gold } },
      };
    });
  }

  const dataRows = rows.filter((row) => !isPdfTotalRow(row));
  rows.forEach((row, idx) => {
    const totalRow = isPdfTotalRow(row);
    const values = {};
    columns.forEach((col) => {
      values[col.key] = row[col.key] == null ? '' : row[col.key];
    });
    if (plain && totalRow) {
      const firstAmountIdx = firstTotalAmountIdx(columns);
      columns.forEach((col, i) => {
        if (i < firstAmountIdx) values[col.key] = i === 0 ? 'Grand Total' : '';
      });
    }
    const excelRow = sheet.addRow(values);
    excelRow.height = plain ? estimateExcelRowHeight(row, columns) : 18;
    if (plain && totalRow) {
      const firstAmountIdx = firstTotalAmountIdx(columns);
      if (firstAmountIdx > 1) {
        try {
          sheet.mergeCells(excelRow.number, 1, excelRow.number, firstAmountIdx);
        } catch {
          /* already merged */
        }
      }
    }
    excelRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      const col = columns[colNumber - 1];
      cell.font = {
        name: 'Calibri',
        size: totalRow ? 10 + (Number(totalRowBoost) || 0) : 9.5,
        bold: totalRow,
        color: { argb: plain ? (totalRow ? navy : 'FF1A2A3A') : 'FF1A2A3A' },
      };
      cell.alignment = {
        vertical: col?.wrap ? 'top' : 'middle',
        horizontal: plain ? plainCellAlign(col) : colAlign(col),
        wrapText: Boolean(col?.wrap),
      };
      if (plain) {
        cell.border = totalRow
          ? {
              top: { style: 'medium', color: { argb: navy } },
              bottom: { style: 'medium', color: { argb: navy } },
              left: thinLine,
              right: thinLine,
            }
          : gridBorder;
        if (totalRow) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8EEF5' } };
        } else if (idx % 2 === 1) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: zebra } };
        }
      } else {
        if (idx % 2 === 1) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: zebra } };
        }
        cell.border = { bottom: { style: 'hair', color: { argb: 'FFD6DEE8' } } };
      }
      if (col?.numFmt) cell.numFmt = col.numFmt;
    });
  });

  if (!plain && meta.extraLine) {
    const extra = sheet.addRow([]);
    extra.getCell(1).value = meta.extraLine;
    extra.getCell(1).font = { name: 'Calibri', size: 9, italic: true, color: { argb: muted } };
    sheet.mergeCells(extra.number, 1, extra.number, lastCol);
  }

  if (!plain) {
    const summaryRow = sheet.addRow([]);
    summaryRow.getCell(1).value = countLabel;
    summaryRow.getCell(1).font = { name: 'Calibri', size: 10, bold: true, color: { argb: navy } };
    sheet.mergeCells(summaryRow.number, 1, summaryRow.number, lastCol);
  }

  sheet.headerFooter.oddFooter = plain
    ? `&L${brand.name}  |  ${confidentialLabel || title}&CDated: ${formatDateTime(
        meta.generatedAt || new Date()
      )}&RPage &P of &N`
    : `&L${brand.name}  |  ${confidentialLabel}&C&P / &N&RGenerated ${formatDate(
        meta.generatedAt || new Date()
      )}`;
  // Keep Grand Total outside the filter range so sorting does not mix it into data.
  sheet.autoFilter = {
    from: { row: headerRows, column: 1 },
    to: { row: headerRows + Math.max(dataRows.length, 1), column: lastCol },
  };
}

async function renderBrandedExcel({
  title,
  sheetName,
  confidentialLabel,
  columns,
  rows,
  meta = {},
  // Default to the Paid Fee Summary Excel look for all academy reports.
  plain = true,
  additionalSheets = [],
  layout = 'landscape',
  fitOnePage = false,
  lightHeader = false,
  headerFill = null,
  totalRowBoost = 0,
}) {
  const brand = ACADEMY_BRAND;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = brand.name;
  workbook.company = brand.legalName;
  workbook.created = new Date();
  workbook.modified = new Date();

  populateExcelSheet(workbook, {
    title,
    sheetName,
    confidentialLabel,
    columns,
    rows,
    meta,
    plain,
    brand,
    layout,
    fitOnePage,
    lightHeader,
    headerFill,
    totalRowBoost,
  });

  (Array.isArray(additionalSheets) ? additionalSheets : []).forEach((extra, idx) => {
    if (!extra?.columns?.length) return;
    populateExcelSheet(workbook, {
      title: extra.title || title,
      sheetName: extra.sheetName || `Detail ${idx + 1}`,
      confidentialLabel: extra.confidentialLabel || confidentialLabel,
      columns: extra.columns,
      rows: extra.rows || [],
      meta: { ...meta, ...(extra.meta || {}) },
      plain,
      brand,
      layout: extra.layout || layout,
      fitOnePage: extra.fitOnePage ?? fitOnePage,
      lightHeader: extra.lightHeader ?? lightHeader,
      headerFill: extra.headerFill === undefined ? headerFill : extra.headerFill,
      totalRowBoost,
    });
  });

  return workbook.xlsx.writeBuffer();
}

module.exports = {
  formatDate,
  formatDateTime,
  pdfLine,
  fitText,
  drawPdfLetterhead,
  drawPdfLetterheadPlain,
  drawPdfTitlePlain,
  drawPdfFooterText,
  drawPdfFooterTextPlain,
  drawPdfTitle,
  drawPdfColumnLines,
  drawPdfTableHeader,
  drawPdfRow,
  pdfRowHeight,
  renderBrandedPdf,
  renderBrandedExcel,
  ACADEMY_BRAND: require('../../config/academyBrand').ACADEMY_BRAND,
  resolveLogoPath: require('../../config/academyBrand').resolveLogoPath,
};
