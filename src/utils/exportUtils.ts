import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  Packer,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import * as XLSX from 'xlsx';
import { ActiveDocument, BrandingConfig, ReviewIssue, ReviewReportData } from '../types';
import { base64ToUint8Array, formatDate } from './documentParser';

function triggerDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Keep WinAnsi safe string for pdf-lib StandardFonts (non-ASCII Devanagari handled via Print/PDF or DOCX)
function toWinAnsiSafe(input: string): string {
  return (input || '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u00B7/g, '|')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
}

function wrapText(text: string, maxChars: number): string[] {
  const safe = toWinAnsiSafe(text);
  const words = safe.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    if ((line + ' ' + w).trim().length > maxChars) {
      if (line) lines.push(line);
      line = w;
    } else {
      line = (line + ' ' + w).trim();
    }
  }
  if (line) lines.push(line);
  return lines.length > 0 ? lines : [''];
}

export async function exportBrandedPdfReport(
  report: ReviewReportData,
  branding: BrandingConfig,
  doc?: ActiveDocument
): Promise<{ usedPrintFallbackNotice?: string }> {
  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const navy = rgb(0.059, 0.161, 0.29); // #0F294A
  const blue = rgb(0.145, 0.388, 0.922); // #2563EB
  const slate = rgb(0.28, 0.33, 0.41);
  const dark = rgb(0.06, 0.09, 0.16);
  const lightBg = rgb(0.95, 0.97, 1.0);
  const borderCol = rgb(0.84, 0.88, 0.93);

  const pageWidth = 595.28; // A4
  const pageHeight = 841.89;
  const margin = 42;
  const footerHeight = 46;

  let logoImage: Awaited<ReturnType<typeof pdfDoc.embedPng>> | null = null;
  if (branding.logoUrl) {
    try {
      const resp = await fetch(branding.logoUrl);
      if (resp.ok) {
        const bytes = await resp.arrayBuffer();
        const ct = resp.headers.get('content-type') || '';
        logoImage = ct.includes('jpeg') || ct.includes('jpg')
          ? await pdfDoc.embedJpg(bytes)
          : await pdfDoc.embedPng(bytes);
      }
    } catch {
      logoImage = null;
    }
  }

  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;

  const drawHeader = (p: typeof page) => {
    // Navy top band
    p.drawRectangle({ x: 0, y: pageHeight - 76, width: pageWidth, height: 76, color: navy });
    if (logoImage) {
      p.drawImage(logoImage, { x: margin, y: pageHeight - 64, width: 46, height: 46 });
    }
    const textX = logoImage ? margin + 58 : margin;
    p.drawText(toWinAnsiSafe(branding.schoolName), {
      x: textX,
      y: pageHeight - 36,
      size: 14,
      font: fontBold,
      color: rgb(1, 1, 1),
    });
    p.drawText(toWinAnsiSafe(branding.headerSubtitle), {
      x: textX,
      y: pageHeight - 54,
      size: 9,
      font,
      color: rgb(0.8, 0.88, 0.98),
    });
    p.drawText(toWinAnsiSafe(`Ref: ${report.reportId}`), {
      x: pageWidth - margin - 115,
      y: pageHeight - 36,
      size: 8.5,
      font: fontBold,
      color: rgb(1, 1, 1),
    });
    p.drawText(toWinAnsiSafe(`Date: ${formatDate(report.reviewDate)}`), {
      x: pageWidth - margin - 115,
      y: pageHeight - 52,
      size: 8,
      font,
      color: rgb(0.8, 0.88, 0.98),
    });
  };

  const drawFooter = (p: typeof page, pageNum: number, total: number) => {
    p.drawLine({
      start: { x: margin, y: 38 },
      end: { x: pageWidth - margin, y: 38 },
      thickness: 0.6,
      color: borderCol,
    });
    p.drawText(toWinAnsiSafe(branding.footerText), {
      x: margin,
      y: 23,
      size: 7.5,
      font,
      color: slate,
    });
    p.drawText(`Page ${pageNum} of ${total}`, {
      x: pageWidth - margin - 52,
      y: 23,
      size: 7.5,
      font: fontBold,
      color: navy,
    });
  };

  const ensureSpace = (needed: number) => {
    if (y - needed < footerHeight + 18) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      drawHeader(page);
      y = pageHeight - 98;
    }
  };

  drawHeader(page);
  y = pageHeight - 102;

  // Report Metadata Card
  page.drawRectangle({
    x: margin,
    y: y - 74,
    width: pageWidth - margin * 2,
    height: 74,
    color: lightBg,
    borderColor: borderCol,
    borderWidth: 0.8,
  });

  page.drawText(toWinAnsiSafe(report.documentTitle).slice(0, 62), {
    x: margin + 12,
    y: y - 22,
    size: 13,
    font: fontBold,
    color: navy,
  });
  page.drawText(
    toWinAnsiSafe(
      `Category: ${report.documentType}  |  Status: ${report.reviewStatus}  |  Score: ${report.overallScore}/100`
    ),
    { x: margin + 12, y: y - 42, size: 9, font: fontBold, color: blue }
  );
  page.drawText(
    toWinAnsiSafe(
      `Dept: ${doc?.metadata.department || 'N/A'}  |  Teacher: ${doc?.metadata.teacherName || 'N/A'}  |  Session: ${doc?.metadata.academicSession || '2026-27'}`
    ),
    { x: margin + 12, y: y - 59, size: 8, font, color: slate }
  );
  y -= 94;

  // Executive Summary
  page.drawText('Executive Summary', { x: margin, y, size: 11, font: fontBold, color: navy });
  y -= 15;
  for (const line of wrapText(report.executiveSummary, 96)) {
    ensureSpace(14);
    page.drawText(line, { x: margin, y, size: 9, font, color: dark });
    y -= 13;
  }
  y -= 10;

  // Category Scores Table
  ensureSpace(40);
  page.drawText('Category-wise Evaluation', { x: margin, y, size: 11, font: fontBold, color: navy });
  y -= 18;
  for (const cs of report.categoryScores) {
    ensureSpace(18);
    page.drawRectangle({
      x: margin,
      y: y - 4,
      width: pageWidth - margin * 2,
      height: 16,
      color: rgb(0.98, 0.99, 1),
      borderColor: borderCol,
      borderWidth: 0.4,
    });
    page.drawText(toWinAnsiSafe(cs.category).slice(0, 48), {
      x: margin + 8,
      y,
      size: 8.5,
      font,
      color: dark,
    });
    const scoreTxt = cs.evaluated && cs.score !== null ? `${cs.score}/100 (${cs.issueCount} issues)` : 'Not evaluated';
    page.drawText(scoreTxt, {
      x: pageWidth - margin - 120,
      y,
      size: 8.5,
      font: fontBold,
      color: cs.evaluated ? navy : slate,
    });
    y -= 17;
  }
  y -= 10;

  // Issues list
  ensureSpace(35);
  page.drawText(`Detailed Findings (${report.issues.length})`, {
    x: margin,
    y,
    size: 11,
    font: fontBold,
    color: navy,
  });
  y -= 16;

  if (report.issues.length === 0) {
    page.drawText(
      'No significant issues were detected according to the selected review parameters.',
      { x: margin, y, size: 9, font, color: dark }
    );
    y -= 18;
  } else {
    for (const issue of report.issues) {
      const origLines = wrapText(`Original: ${issue.originalText || '(Missing section)'}`, 90);
      const corrLines = wrapText(`Suggested: ${issue.editedCorrection || issue.suggestedCorrection}`, 90);
      const expLines = wrapText(`Reason: ${issue.explanation}`, 92);
      const blockHeight = 20 + (origLines.length + corrLines.length + expLines.length) * 11 + 10;
      ensureSpace(blockHeight);

      page.drawRectangle({
        x: margin,
        y: y - blockHeight + 10,
        width: pageWidth - margin * 2,
        height: blockHeight - 4,
        color: rgb(1, 1, 1),
        borderColor: borderCol,
        borderWidth: 0.6,
      });

      const sevColor =
        issue.severity === 'critical'
          ? rgb(0.86, 0.15, 0.15)
          : issue.severity === 'major'
            ? rgb(0.85, 0.47, 0.02)
            : blue;

      page.drawText(
        toWinAnsiSafe(`[${issue.severity.toUpperCase()}] ${issue.id} - ${issue.category} (Pg ${issue.pageNumber}${issue.cellRef ? `, Cell ${issue.cellRef}` : ''})`),
        { x: margin + 8, y: y - 4, size: 8, font: fontBold, color: sevColor }
      );
      page.drawText(toWinAnsiSafe(`Status: ${issue.status}`), {
        x: pageWidth - margin - 82,
        y: y - 4,
        size: 7.5,
        font,
        color: slate,
      });
      y -= 17;

      for (const l of origLines) {
        page.drawText(l, { x: margin + 8, y, size: 8, font, color: rgb(0.55, 0.12, 0.12) });
        y -= 11;
      }
      for (const l of corrLines) {
        page.drawText(l, { x: margin + 8, y, size: 8, font: fontBold, color: rgb(0.09, 0.42, 0.2) });
        y -= 11;
      }
      for (const l of expLines) {
        page.drawText(l, { x: margin + 8, y, size: 7.8, font, color: slate });
        y -= 11;
      }
      y -= 10;
    }
  }

  // Recommendations & Signatories
  if (report.recommendations.length > 0) {
    ensureSpace(40);
    page.drawText('Key Recommendations', { x: margin, y, size: 11, font: fontBold, color: navy });
    y -= 15;
    for (const rec of report.recommendations) {
      for (const line of wrapText(`- ${rec}`, 94)) {
        ensureSpace(13);
        page.drawText(line, { x: margin, y, size: 8.5, font, color: dark });
        y -= 12;
      }
    }
    y -= 10;
  }

  // Signature block
  ensureSpace(64);
  const sigCount = Math.max(1, branding.signatories.length);
  const sigWidth = (pageWidth - margin * 2) / sigCount;
  y -= 28;
  branding.signatories.forEach((sig, i) => {
    const sx = margin + i * sigWidth + 6;
    page.drawLine({
      start: { x: sx, y },
      end: { x: sx + sigWidth - 18, y },
      thickness: 0.7,
      color: slate,
    });
    page.drawText(toWinAnsiSafe(sig).slice(0, 22), {
      x: sx,
      y: y - 12,
      size: 7.5,
      font: fontBold,
      color: navy,
    });
  });

  // Stamp page numbers on every page
  const allPages = pdfDoc.getPages();
  allPages.forEach((p, idx) => drawFooter(p, idx + 1, allPages.length));

  const pdfBytes = await pdfDoc.save();
  const blob = new Blob([pdfBytes as unknown as BlobPart], { type: 'application/pdf' });
  const safeName = report.documentTitle.replace(/[^a-z0-9-_]+/gi, '_').slice(0, 48);
  triggerDownload(blob, `${safeName}_Review_Report.pdf`);

  if (report.reportLanguage === 'hi' || report.reportLanguage === 'both') {
    return {
      usedPrintFallbackNotice:
        'For crisp Hindi (Devanagari) script inside PDF, use the "Print / Save as PDF" button or download the Word (.docx) report which preserves full Unicode Devanagari fonts.',
    };
  }
  return {};
}

export async function exportAnnotatedPdf(
  doc: ActiveDocument,
  report: ReviewReportData
): Promise<void> {
  if (!doc.fileArrayBufferBase64 && doc.fileUrl) {
    const resp = await fetch(doc.fileUrl);
    if (!resp.ok) throw new Error('Unable to load original PDF bytes.');
    const buf = await resp.arrayBuffer();
    const pdfDoc = await PDFDocument.load(buf);
    await appendAnnotationSummary(pdfDoc, doc, report);
    const bytes = await pdfDoc.save();
    triggerDownload(
      new Blob([bytes as unknown as BlobPart], { type: 'application/pdf' }),
      `${doc.fileName.replace(/\.pdf$/i, '')}_Annotated.pdf`
    );
    return;
  }

  if (!doc.fileArrayBufferBase64) {
    throw new Error('Original PDF binary is not loaded in this session.');
  }

  const rawBytes = base64ToUint8Array(doc.fileArrayBufferBase64);
  const pdfDoc = await PDFDocument.load(rawBytes);
  await appendAnnotationSummary(pdfDoc, doc, report);
  const bytes = await pdfDoc.save();
  triggerDownload(
    new Blob([bytes as unknown as BlobPart], { type: 'application/pdf' }),
    `${doc.fileName.replace(/\.pdf$/i, '')}_Annotated.pdf`
  );
}

async function appendAnnotationSummary(
  pdfDoc: PDFDocument,
  doc: ActiveDocument,
  report: ReviewReportData
) {
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const navy = rgb(0.059, 0.161, 0.29);

  // Stamp quiet top-right review banner + bottom margin notes on original pages without altering body text
  const pages = pdfDoc.getPages();
  for (let i = 0; i < pages.length; i++) {
    const p = pages[i];
    const { width, height } = p.getSize();
    const pageIssues = report.issues.filter((iss) => iss.pageNumber === i + 1);
    if (pageIssues.length > 0) {
      p.drawRectangle({
        x: width - 190,
        y: height - 22,
        width: 182,
        height: 16,
        color: rgb(0.95, 0.97, 1),
        borderColor: navy,
        borderWidth: 0.5,
      });
      p.drawText(
        `AI Review: ${pageIssues.length} note(s) | See Appendix`,
        { x: width - 183, y: height - 17, size: 7, font: fontBold, color: navy }
      );
    }
  }

  // Append dedicated annotation ledger page preserving original layout integrity
  const appendix = pdfDoc.addPage([595.28, 841.89]);
  let y = 795;
  appendix.drawRectangle({ x: 0, y: 785, width: 595.28, height: 57, color: navy });
  appendix.drawText('Choithram AI Review - Annotation Appendix', {
    x: 38,
    y: 808,
    size: 13,
    font: fontBold,
    color: rgb(1, 1, 1),
  });
  y = 758;
  appendix.drawText(
    toWinAnsiSafe(`Original File: ${doc.fileName} | Score: ${report.overallScore}/100 | Status: ${report.reviewStatus}`),
    { x: 38, y, size: 9, font: fontBold, color: navy }
  );
  y -= 16;
  appendix.drawText(
    'Note: Original PDF layout is preserved intact. Below are the verified corrections and annotations mapped by page.',
    { x: 38, y, size: 8, font, color: rgb(0.35, 0.4, 0.48) }
  );
  y -= 24;

  for (const iss of report.issues) {
    if (y < 70) break;
    appendix.drawText(
      toWinAnsiSafe(`${iss.id} [Pg ${iss.pageNumber} | ${iss.severity.toUpperCase()} | ${iss.status}] ${iss.category}`),
      { x: 38, y, size: 8.5, font: fontBold, color: navy }
    );
    y -= 12;
    appendix.drawText(
      toWinAnsiSafe(`  Original: ${iss.originalText || '(Missing)'}`).slice(0, 102),
      { x: 38, y, size: 7.8, font, color: rgb(0.58, 0.1, 0.1) }
    );
    y -= 11;
    appendix.drawText(
      toWinAnsiSafe(`  Suggested: ${iss.editedCorrection || iss.suggestedCorrection}`).slice(0, 102),
      { x: 38, y, size: 7.8, font, color: rgb(0.08, 0.4, 0.2) }
    );
    y -= 16;
  }
}

export async function exportBrandedWordReport(
  report: ReviewReportData,
  branding: BrandingConfig,
  doc?: ActiveDocument
): Promise<void> {
  const border = { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' };
  const borders = { top: border, bottom: border, left: border, right: border };

  const issueRows = report.issues.map(
    (iss) =>
      new TableRow({
        children: [
          new TableCell({
            borders,
            width: { size: 12, type: WidthType.PERCENTAGE },
            children: [
              new Paragraph({ children: [new TextRun({ text: iss.id, bold: true, size: 18 })] }),
              new Paragraph({
                children: [new TextRun({ text: `Pg ${iss.pageNumber}${iss.cellRef ? ` (${iss.cellRef})` : ''}`, size: 16, color: '475569' })],
              }),
            ],
          }),
          new TableCell({
            borders,
            width: { size: 18, type: WidthType.PERCENTAGE },
            children: [
              new Paragraph({ children: [new TextRun({ text: iss.category, bold: true, size: 18 })] }),
              new Paragraph({ children: [new TextRun({ text: iss.severity.toUpperCase(), size: 15, color: iss.severity === 'critical' ? 'DC2626' : 'D97706' })] }),
            ],
          }),
          new TableCell({
            borders,
            width: { size: 22, type: WidthType.PERCENTAGE },
            children: [new Paragraph({ children: [new TextRun({ text: iss.originalText || '(Missing section)', size: 18, color: '991B1B' })] })],
          }),
          new TableCell({
            borders,
            width: { size: 24, type: WidthType.PERCENTAGE },
            children: [new Paragraph({ children: [new TextRun({ text: iss.editedCorrection || iss.suggestedCorrection, size: 18, color: '166534' })] })],
          }),
          new TableCell({
            borders,
            width: { size: 24, type: WidthType.PERCENTAGE },
            children: [
              new Paragraph({ children: [new TextRun({ text: iss.explanation, size: 17 })] }),
              ...(iss.explanationHi && (report.reportLanguage === 'hi' || report.reportLanguage === 'both')
                ? [new Paragraph({ children: [new TextRun({ text: iss.explanationHi, size: 17, color: '334155' })] })]
                : []),
            ],
          }),
        ],
      })
  );

  const wordDoc = new Document({
    sections: [
      {
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({ text: `${branding.schoolName}  |  ${report.reportId}`, size: 16, color: '475569' }),
                ],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({ text: `${branding.footerText}  —  Page `, size: 16, color: '64748B' }),
                  new TextRun({ children: [PageNumber.CURRENT], size: 16, color: '0F294A', bold: true }),
                ],
              }),
            ],
          }),
        },
        children: [
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                children: [
                  new TableCell({
                    shading: { fill: '0F294A', type: ShadingType.CLEAR, color: 'auto' },
                    margins: { top: 200, bottom: 200, left: 240, right: 240 },
                    children: [
                      new Paragraph({
                        children: [new TextRun({ text: branding.schoolName, bold: true, size: 30, color: 'FFFFFF' })],
                      }),
                      new Paragraph({
                        children: [new TextRun({ text: branding.headerSubtitle, size: 19, color: 'DBEAFE' })],
                      }),
                    ],
                  }),
                ],
              }),
            ],
          }),
          new Paragraph({ text: '', spacing: { after: 200 } }),
          new Paragraph({
            heading: HeadingLevel.HEADING_1,
            children: [new TextRun({ text: report.documentTitle, bold: true, color: '0F294A', size: 28 })],
          }),
          new Paragraph({
            spacing: { after: 180 },
            children: [
              new TextRun({
                text: `Report ID: ${report.reportId}  |  Date: ${formatDate(report.reviewDate)}  |  Category: ${report.documentType}  |  Score: ${report.overallScore}/100  |  Status: ${report.reviewStatus}`,
                size: 19,
                color: '2563EB',
                bold: true,
              }),
            ],
          }),
          new Paragraph({
            spacing: { after: 120 },
            children: [
              new TextRun({
                text: `Department: ${doc?.metadata.department || 'N/A'}  |  Teacher: ${doc?.metadata.teacherName || 'N/A'}  |  Session: ${doc?.metadata.academicSession || '2026–27'}`,
                size: 18,
                color: '475569',
              }),
            ],
          }),
          new Paragraph({
            heading: HeadingLevel.HEADING_2,
            children: [new TextRun({ text: 'Executive Summary / कार्यकारी सारांश', bold: true, color: '0F294A', size: 24 })],
          }),
          new Paragraph({ text: report.executiveSummary, spacing: { after: 120 } }),
          ...(report.executiveSummaryHi && (report.reportLanguage === 'hi' || report.reportLanguage === 'both')
            ? [
                new Paragraph({
                  spacing: { after: 200 },
                  children: [new TextRun({ text: report.executiveSummaryHi, color: '1E293B', size: 20 })],
                }),
              ]
            : []),
          new Paragraph({
            heading: HeadingLevel.HEADING_2,
            children: [new TextRun({ text: `Detailed Findings (${report.issues.length})`, bold: true, color: '0F294A', size: 24 })],
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                tableHeader: true,
                children: ['ID / Ref', 'Category', 'Original Text', 'Suggested Correction', 'Explanation'].map(
                  (h) =>
                    new TableCell({
                      borders,
                      shading: { fill: 'F1F5F9', type: ShadingType.CLEAR, color: 'auto' },
                      children: [new Paragraph({ children: [new TextRun({ text: h, bold: true, size: 18, color: '0F294A' })] })],
                    })
                ),
              }),
              ...issueRows,
            ],
          }),
          new Paragraph({ text: '', spacing: { after: 240 } }),
          new Paragraph({
            heading: HeadingLevel.HEADING_2,
            children: [new TextRun({ text: 'Recommendations / सुझाव', bold: true, color: '0F294A', size: 24 })],
          }),
          ...report.recommendations.map((r) => new Paragraph({ text: `• ${r}`, spacing: { after: 60 } })),
          ...(report.recommendationsHi && (report.reportLanguage === 'hi' || report.reportLanguage === 'both')
            ? report.recommendationsHi.map((r) => new Paragraph({ text: `• ${r}`, spacing: { after: 60 } }))
            : []),
          ...(report.reviewerComments
            ? [
                new Paragraph({ text: '', spacing: { after: 140 } }),
                new Paragraph({
                  heading: HeadingLevel.HEADING_2,
                  children: [new TextRun({ text: 'Reviewer Comments', bold: true, color: '0F294A', size: 22 })],
                }),
                new Paragraph({ text: report.reviewerComments }),
              ]
            : []),
          new Paragraph({ text: '', spacing: { after: 400 } }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                children: branding.signatories.map(
                  (sig) =>
                    new TableCell({
                      borders: {
                        top: { style: BorderStyle.SINGLE, size: 6, color: '64748B' },
                        bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
                        left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
                        right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
                      },
                      margins: { top: 120, right: 120 },
                      children: [new Paragraph({ children: [new TextRun({ text: sig, bold: true, size: 16, color: '0F294A' })] })],
                    })
                ),
              }),
            ],
          }),
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(wordDoc);
  const safeName = report.documentTitle.replace(/[^a-z0-9-_]+/gi, '_').slice(0, 48);
  triggerDownload(blob, `${safeName}_Review_Report.docx`);
}

export async function exportCorrectedDocx(
  doc: ActiveDocument,
  issues: ReviewIssue[]
): Promise<void> {
  const accepted = issues.filter(
    (i) => (i.status === 'accepted' || i.status === 'resolved') && i.originalText.trim().length > 0
  );

  const paragraphs: Paragraph[] = [
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      children: [new TextRun({ text: doc.metadata.documentTitle, bold: true, color: '0F294A' })],
    }),
    new Paragraph({
      spacing: { after: 180 },
      children: [
        new TextRun({
          text: `Corrected export (${accepted.length} accepted correction(s) applied)`,
          italics: true,
          color: '475569',
          size: 18,
        }),
      ],
    }),
  ];

  for (const page of doc.pagesText) {
    let text = page.text;
    for (const iss of accepted) {
      if (iss.pageNumber === page.pageNumber || doc.fileKind === 'docx') {
        const replacement = iss.editedCorrection || iss.suggestedCorrection;
        if (replacement && text.includes(iss.originalText)) {
          text = text.replace(iss.originalText, replacement);
        }
      }
    }
    const lines = text.split(/\n+/);
    for (const line of lines) {
      paragraphs.push(new Paragraph({ text: line, spacing: { after: 100 } }));
    }
  }

  const wordDoc = new Document({ sections: [{ children: paragraphs }] });
  const blob = await Packer.toBlob(wordDoc);
  triggerDownload(blob, `${doc.fileName.replace(/\.[^.]+$/, '')}_Corrected.docx`);
}

export function exportCorrectedExcel(doc: ActiveDocument, issues: ReviewIssue[]): void {
  const wb = XLSX.utils.book_new();
  const sheets = doc.sheets || [];
  const accepted = issues.filter((i) => i.status === 'accepted' || i.status === 'resolved');

  for (const sheet of sheets) {
    const cloned = sheet.rows.map((r) => [...r]);
    for (const iss of accepted) {
      if ((!iss.sheetName || iss.sheetName === sheet.name) && iss.originalText) {
        const replacement = iss.editedCorrection || iss.suggestedCorrection;
        for (let r = 0; r < cloned.length; r++) {
          for (let c = 0; c < cloned[r].length; c++) {
            if (cloned[r][c]?.includes(iss.originalText)) {
              cloned[r][c] = cloned[r][c].replace(iss.originalText, replacement);
            }
          }
        }
      }
    }
    const ws = XLSX.utils.aoa_to_sheet(cloned);
    XLSX.utils.book_append_sheet(wb, ws, sheet.name.slice(0, 31));
  }

  // Append Review Audit Log sheet
  const logRows = [
    ['Issue ID', 'Severity', 'Category', 'Sheet', 'Cell', 'Original Text', 'Suggested Correction', 'Status', 'Explanation'],
    ...issues.map((i) => [
      i.id,
      i.severity,
      i.category,
      i.sheetName || '',
      i.cellRef || '',
      i.originalText,
      i.editedCorrection || i.suggestedCorrection,
      i.status,
      i.explanation,
    ]),
  ];
  const logWs = XLSX.utils.aoa_to_sheet(logRows);
  XLSX.utils.book_append_sheet(wb, logWs, 'AI Review Audit Log');

  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  triggerDownload(
    new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `${doc.fileName.replace(/\.[^.]+$/, '')}_Reviewed.xlsx`
  );
}
